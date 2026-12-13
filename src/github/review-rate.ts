import { settings } from '../config.js';
import type { ReviewRateResult, ReviewRateSample, ReviewRepositorySample } from '../types.js';

interface PullRequest {
  number: number;
  user: { login: string; type?: string } | null;
  merged_at: string | null;
  base: { ref: string };
}

export interface PullRequestReview {
  user: { login: string; type?: string } | null;
  state: string;
  submitted_at: string | null;
}

/** A merged pull request with its reviews, ready to be tallied without more API calls. */
export interface ReviewPullRequest {
  repo: string;
  base: string;
  author: string;
  mergedAt: string | null;
  reviews: PullRequestReview[];
}

async function api<T>(path: string): Promise<T> {
  const response = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${settings.github.token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'hercfit-metrics',
    },
  });
  if (!response.ok) {
    throw new Error(`GitHub ${response.status} on ${path}: ${(await response.text()).slice(0, 200)}`);
  }
  return (await response.json()) as T;
}

function isBot(login: string): boolean {
  return login.endsWith('[bot]') || login.endsWith('-bot');
}

/** Latest review state per human reviewer; a later CHANGES_REQUESTED overrides an APPROVED. */
export function approvers(reviews: PullRequestReview[], author: string): Set<string> {
  const latest = new Map<string, { state: string; at: string }>();
  for (const review of reviews) {
    const login = review.user?.login;
    if (!login || login === author || isBot(login)) continue;
    const at = review.submitted_at ?? '';
    const previous = latest.get(login);
    if (!previous || at > previous.at) {
      latest.set(login, { state: review.state, at });
    }
  }
  return new Set(
    [...latest.entries()].filter(([, value]) => value.state === 'APPROVED').map(([login]) => login),
  );
}

function sample(merged: number, reviewed: number): ReviewRateSample {
  const rate = merged > 0 ? Math.round((reviewed / merged) * 1000) / 10 : null;
  return { merged, reviewed, rate, meetsTarget: rate !== null && rate >= settings.thresholds.reviewRate };
}

/**
 * Splits the review rate in two scopes: the report week and the cumulative
 * project. Only merges into the integration branch count; a PR merged into a
 * feature branch was not integrated into the common branch.
 */
export function tally(
  entries: ReviewPullRequest[],
  start: string,
  end: string,
  branch: string,
): { week: ReviewRateSample; project: ReviewRateSample; repositories: ReviewRepositorySample[] } {
  const byRepo = new Map<string, ReviewRepositorySample>();
  let weekMerged = 0;
  let weekReviewed = 0;
  let projectMerged = 0;
  let projectReviewed = 0;

  for (const entry of entries) {
    if (entry.base !== branch) continue;
    if (entry.mergedAt === null || entry.mergedAt >= end) continue;

    const reviewed = approvers(entry.reviews, entry.author).size >= 2;
    const inWeek = entry.mergedAt >= start;

    projectMerged += 1;
    if (reviewed) projectReviewed += 1;
    if (inWeek) {
      weekMerged += 1;
      if (reviewed) weekReviewed += 1;
    }

    const counts = byRepo.get(entry.repo) ?? {
      repo: entry.repo,
      week: { merged: 0, reviewed: 0 },
      project: { merged: 0, reviewed: 0 },
    };
    counts.project.merged += 1;
    if (reviewed) counts.project.reviewed += 1;
    if (inWeek) {
      counts.week.merged += 1;
      if (reviewed) counts.week.reviewed += 1;
    }
    byRepo.set(entry.repo, counts);
  }

  return {
    week: sample(weekMerged, weekReviewed),
    project: sample(projectMerged, projectReviewed),
    repositories: [...byRepo.values()],
  };
}

export async function reviewRate(start: string, end: string): Promise<ReviewRateResult> {
  const branch = settings.github.integrationBranch;
  const entries: ReviewPullRequest[] = [];
  let closed = 0;
  let merged = 0;
  let mergedToBranch = 0;
  let unmerged = 0;

  for (const repo of settings.github.repositories) {
    for (let page = 1; page <= 10; page += 1) {
      const pullRequests = await api<PullRequest[]>(
        `/repos/${repo}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`,
      );
      if (pullRequests.length === 0) break;

      for (const pullRequest of pullRequests) {
        closed += 1;
        if (!pullRequest.merged_at) {
          unmerged += 1;
          continue;
        }
        merged += 1;
        if (pullRequest.base?.ref !== branch) continue;
        mergedToBranch += 1;

        const mergedAt = pullRequest.merged_at.slice(0, 10);
        if (mergedAt >= end) continue;
        const reviews = await api<PullRequestReview[]>(
          `/repos/${repo}/pulls/${pullRequest.number}/reviews?per_page=100`,
        );
        entries.push({
          repo,
          base: pullRequest.base.ref,
          author: pullRequest.user?.login ?? '',
          mergedAt,
          reviews,
        });
      }
    }
  }

  const result = tally(entries, start, end, branch);
  return {
    ...result.week,
    project: result.project,
    totals: { closed, merged, mergedToBranch, unmerged },
    repositories: result.repositories,
  };
}
