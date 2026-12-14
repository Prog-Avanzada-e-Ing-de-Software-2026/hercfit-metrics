import { settings } from '../config.js';
import type { HuPlanWeek, WeekWindow } from '../config.js';
import { storyNumberOf } from '../github/merges.js';
import { round } from './cycle-time.js';
import type { SpComplianceResult, SpComplianceWeek, StoryTrace } from '../types.js';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function pointsOf(traces: StoryTrace[]): number {
  return round2(traces.reduce((sum, trace) => sum + (trace.points ?? 0), 0));
}

function tracesFor(traces: StoryTrace[], plan: HuPlanWeek): StoryTrace[] {
  const planned = new Set(plan.historias ?? []);
  return traces.filter((trace) => {
    const story = storyNumberOf(trace.name);
    return story !== null && planned.has(story);
  });
}

/**
 * Planned Story Points for a week. When the plan lists the stories, their own
 * estimates are summed. When it only gives a count, the backlog SP is split in
 * proportion to that count: the neutral assumption if the plan does not say
 * which stories go to which week.
 */
function plannedSpFor(
  traces: StoryTrace[],
  plan: HuPlanWeek,
  totalSp: number,
  totalHus: number,
): number {
  if (plan.historias && plan.historias.length > 0) {
    return pointsOf(tracesFor(traces, plan));
  }

  const expected = plan.esperadas ?? 0;
  return totalHus > 0 ? round2((totalSp * expected) / totalHus) : 0;
}

/**
 * 3.3 Story Point compliance: planned SP from the project plan against the SP
 * of the planned stories that reached Done during the same week. A week may
 * re-plan the stories that slipped from an earlier week. Only closed
 * development weeks with a plan entry are evaluated.
 */
export function spCompliance(
  traces: StoryTrace[],
  weeks: WeekWindow[],
  plan: Map<number, HuPlanWeek>,
  today: string,
): SpComplianceResult {
  const totalHus = traces.length;
  const totalSp = pointsOf(traces);
  const target = settings.thresholds.spCompliance;

  const evaluated: SpComplianceWeek[] = [];
  const unique = new Map<string, { trace: StoryTrace; firstHasta: string }>();
  let allListed = true;

  for (const week of weeks) {
    if (!week.desarrollo || week.hasta > today || !plan.has(week.n)) continue;

    const planWeek = plan.get(week.n)!;
    const listed = Boolean(planWeek.historias && planWeek.historias.length > 0);
    if (!listed) allListed = false;

    const planned = listed ? tracesFor(traces, planWeek) : traces;
    const expectedHus = planWeek.esperadas ?? planWeek.historias?.length ?? 0;
    const plannedSp = listed ? pointsOf(planned) : plannedSpFor(traces, planWeek, totalSp, totalHus);

    const completed = listed
      ? planned.filter((trace) => trace.doneAt !== null && trace.doneAt < week.hasta)
      : planned.filter(
          (trace) => trace.doneAt !== null && trace.doneAt >= week.desde && trace.doneAt < week.hasta,
        );
    const completedSp = pointsOf(completed);
    const lateSp = listed
      ? pointsOf(planned.filter((trace) => trace.doneAt !== null && trace.doneAt >= week.hasta))
      : 0;

    if (listed) {
      for (const trace of planned) {
        if (!unique.has(trace.id)) unique.set(trace.id, { trace, firstHasta: week.hasta });
      }
    }

    const percentage = plannedSp > 0 ? round((completedSp / plannedSp) * 100) : null;
    evaluated.push({
      n: week.n,
      start: week.desde,
      end: week.hasta,
      expectedHus,
      plannedSp,
      completedHus: completed.length,
      completedSp,
      lateSp,
      percentage,
      meetsTarget: percentage === null ? null : percentage >= target,
    });
  }

  let plannedTotal: number;
  let completedTotal: number;
  let deliveredSp: number;
  let lateSp: number;
  let pendingSp: number;

  if (allListed && unique.size > 0) {
    const items = [...unique.values()];
    plannedTotal = pointsOf(items.map((item) => item.trace));
    deliveredSp = pointsOf(items.filter((item) => item.trace.doneAt !== null).map((item) => item.trace));
    completedTotal = deliveredSp;
    lateSp = pointsOf(
      items
        .filter((item) => item.trace.doneAt !== null && item.trace.doneAt >= item.firstHasta)
        .map((item) => item.trace),
    );
    pendingSp = pointsOf(items.filter((item) => item.trace.doneAt === null).map((item) => item.trace));
  } else {
    plannedTotal = round2(evaluated.reduce((sum, week) => sum + week.plannedSp, 0));
    completedTotal = round2(evaluated.reduce((sum, week) => sum + week.completedSp, 0));
    deliveredSp = 0;
    lateSp = 0;
    pendingSp = 0;
  }

  const percentage = plannedTotal > 0 ? round((completedTotal / plannedTotal) * 100) : null;

  return {
    target,
    weeks: evaluated,
    total: {
      plannedSp: plannedTotal,
      completedSp: completedTotal,
      percentage,
      meetsTarget: percentage === null ? null : percentage >= target,
      deliveredSp,
      lateSp,
      pendingSp,
    },
    evaluated: evaluated.length > 0,
    meetsTarget: evaluated.length > 0 ? evaluated.every((week) => week.meetsTarget === true) : true,
  };
}
