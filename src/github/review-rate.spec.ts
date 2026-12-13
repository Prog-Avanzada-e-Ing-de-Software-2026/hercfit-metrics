import { describe, expect, it } from 'vitest';
import { approvers, tally } from './review-rate.js';
import type { PullRequestReview, ReviewPullRequest } from './review-rate.js';

function review(login: string, state: string, at = '2026-12-01T00:00:00Z'): PullRequestReview {
  return { user: { login }, state, submitted_at: at };
}

function pr(overrides: Partial<ReviewPullRequest> = {}): ReviewPullRequest {
  return {
    repo: 'back',
    base: 'develop',
    author: 'author',
    mergedAt: '2026-12-08',
    reviews: [],
    ...overrides,
  };
}

const twoApprovals = [review('ana', 'APPROVED'), review('beto', 'APPROVED')];

describe('aprobaciones de una PR', () => {
  it('cuenta solo el ultimo estado de cada persona', () => {
    expect(approvers([review('ana', 'APPROVED'), review('beto', 'APPROVED')], 'author').size).toBe(2);
    expect(approvers([review('ana', 'APPROVED'), review('ana', 'CHANGES_REQUESTED', '2026-12-02T00:00:00Z')], 'author').size).toBe(0);
    expect(approvers([review('ana', 'CHANGES_REQUESTED'), review('ana', 'APPROVED', '2026-12-02T00:00:00Z')], 'author').size).toBe(1);
  });

  it('excluye al autor y a los bots', () => {
    const reviews = [review('author', 'APPROVED'), review('dependabot[bot]', 'APPROVED'), review('ana', 'APPROVED')];
    expect([...approvers(reviews, 'author')]).toEqual(['ana']);
  });
});

describe('tasa de revision semanal y acumulada', () => {
  it('separa la semana del acumulado del proyecto', () => {
    const entries = [
      pr({ mergedAt: '2026-12-01', reviews: twoApprovals }),
      pr({ mergedAt: '2026-12-08', reviews: twoApprovals }),
      pr({ mergedAt: '2026-12-09', reviews: [review('ana', 'APPROVED')] }),
    ];
    const result = tally(entries, '2026-12-07', '2026-12-14', 'develop');
    expect(result.week).toEqual({ merged: 2, reviewed: 1, rate: 50, meetsTarget: false });
    expect(result.project).toEqual({ merged: 3, reviewed: 2, rate: 66.7, meetsTarget: false });
  });

  it('ignora merges a ramas que no son la rama de integracion', () => {
    const entries = [
      pr({ base: 'feature/modify-plan', reviews: twoApprovals }),
      pr({ base: 'develop', reviews: twoApprovals }),
    ];
    const result = tally(entries, '2026-12-07', '2026-12-14', 'develop');
    expect(result.week.merged).toBe(1);
    expect(result.project.merged).toBe(1);
  });

  it('no cuenta PRs mergeadas despues del cierre del reporte', () => {
    const result = tally([pr({ mergedAt: '2026-12-14', reviews: twoApprovals })], '2026-12-07', '2026-12-14', 'develop');
    expect(result.week.merged).toBe(0);
    expect(result.project.merged).toBe(0);
    expect(result.week.rate).toBeNull();
  });

  it('marca OK cuando el promedio alcanza el objetivo', () => {
    const entries = [
      pr({ mergedAt: '2026-12-08', reviews: twoApprovals }),
      pr({ mergedAt: '2026-12-09', reviews: twoApprovals }),
      pr({ mergedAt: '2026-12-10', reviews: twoApprovals }),
      pr({ mergedAt: '2026-12-11', reviews: [review('ana', 'APPROVED')] }),
    ];
    const result = tally(entries, '2026-12-07', '2026-12-14', 'develop');
    expect(result.week.rate).toBe(75);
    expect(result.week.meetsTarget).toBe(true);
  });

  it('desglosa por repositorio', () => {
    const entries = [
      pr({ repo: 'back', reviews: twoApprovals }),
      pr({ repo: 'front', mergedAt: '2026-12-01', reviews: twoApprovals }),
    ];
    const result = tally(entries, '2026-12-07', '2026-12-14', 'develop');
    expect(result.repositories).toEqual([
      { repo: 'back', week: { merged: 1, reviewed: 1 }, project: { merged: 1, reviewed: 1 } },
      { repo: 'front', week: { merged: 0, reviewed: 0 }, project: { merged: 1, reviewed: 1 } },
    ]);
  });
});
