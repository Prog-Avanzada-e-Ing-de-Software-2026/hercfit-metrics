import { describe, expect, it } from 'vitest';
import { spCompliance } from './sp-compliance.js';
import type { HuPlanWeek, WeekWindow } from '../config.js';
import type { StoryTrace } from '../types.js';

function trace(name: string, points: number, doneAt: string | null): StoryTrace {
  return {
    id: name,
    name,
    points,
    status: doneAt ? 'complete' : 'in progress',
    readyAt: null,
    inProgressAt: null,
    doneAt,
  };
}

function week(n: number, desde: string, hasta: string, desarrollo = true): WeekWindow {
  return { n, desde, hasta, activa: true, desarrollo };
}

const weeks = [
  week(8, '2026-11-30', '2026-12-07'),
  week(9, '2026-12-07', '2026-12-14'),
];

describe('cumplimiento de SP', () => {
  it('reparte el SP del backlog en proporcion a las HU esperadas', () => {
    const traces = [
      trace('HU 1', 5, '2026-12-01'),
      trace('HU 2', 2, '2026-12-08'),
      trace('HU 3', 2, null),
      trace('HU 4', 1, null),
    ];
    const plan = new Map<number, HuPlanWeek>([
      [8, { esperadas: 2 }],
      [9, { esperadas: 2 }],
    ]);

    const result = spCompliance(traces, weeks, plan, '2026-12-14');

    expect(result.weeks.map((item) => item.plannedSp)).toEqual([5, 5]);
    expect(result.weeks.map((item) => item.completedSp)).toEqual([5, 2]);
    expect(result.weeks.map((item) => item.percentage)).toEqual([100, 40]);
    expect(result.total.plannedSp).toBe(10);
    expect(result.total.completedSp).toBe(7);
    expect(result.total.percentage).toBe(70);
    expect(result.total.meetsTarget).toBe(false);
    expect(result.meetsTarget).toBe(false);
  });

  it('suma los SP de las historias cuando el plan las enumera', () => {
    const traces = [trace('HU 1', 5, '2026-12-01'), trace('HU 2', 2, null), trace('HU 3', 2, null)];
    const plan = new Map<number, HuPlanWeek>([[8, { historias: [1, 2] }]]);

    const result = spCompliance(traces, [weeks[0]!], plan, '2026-12-14');

    expect(result.weeks[0]!.expectedHus).toBe(2);
    expect(result.weeks[0]!.plannedSp).toBe(7);
    expect(result.weeks[0]!.completedSp).toBe(5);
    expect(result.weeks[0]!.percentage).toBe(71.4);
    expect(result.meetsTarget).toBe(false);
  });

  it('solo cuenta las HUs planificadas y marca el arrastre como fuera de semana', () => {
    const traces = [
      trace('HU 1', 5, '2026-12-01'),
      trace('HU 2', 2, '2026-12-08'),
      trace('HU 3', 1, '2026-12-09'),
    ];
    const plan = new Map<number, HuPlanWeek>([
      [8, { historias: [1, 2] }],
      [9, { historias: [3] }],
    ]);

    const result = spCompliance(traces, weeks, plan, '2026-12-14');

    expect(result.weeks[0]!.completedSp).toBe(5);
    expect(result.weeks[0]!.lateSp).toBe(2);
    expect(result.weeks[1]!.completedSp).toBe(1);
    expect(result.total).toEqual({
      plannedSp: 8,
      completedSp: 8,
      percentage: 100,
      meetsTarget: true,
      deliveredSp: 8,
      lateSp: 2,
      pendingSp: 0,
    });
  });

  it('solo evalua semanas de desarrollo cerradas y con plan', () => {
    const traces = [trace('HU 1', 5, '2026-12-01')];
    const plan = new Map<number, HuPlanWeek>([
      [3, { esperadas: 1 }],
      [8, { esperadas: 1 }],
      [9, { esperadas: 1 }],
    ]);
    const calendar = [
      week(3, '2026-10-26', '2026-11-02', false),
      week(8, '2026-11-30', '2026-12-07'),
      week(9, '2026-12-07', '2026-12-14'),
    ];

    const result = spCompliance(traces, calendar, plan, '2026-12-10');

    expect(result.weeks.map((item) => item.n)).toEqual([8]);
    expect(result.evaluated).toBe(true);
  });

  it('acepta el umbral exacto y exige que todas las semanas lo alcancen', () => {
    const traces = [
      trace('HU 1', 5, '2026-12-01'),
      trace('HU 2', 4, '2026-12-08'),
      trace('HU 3', 0.5, null),
      trace('HU 4', 0.5, null),
    ];
    const plan = new Map<number, HuPlanWeek>([
      [8, { esperadas: 2 }],
      [9, { esperadas: 2 }],
    ]);

    const result = spCompliance(traces, weeks, plan, '2026-12-14');

    expect(result.weeks.map((item) => item.percentage)).toEqual([100, 80]);
    expect(result.weeks.every((item) => item.meetsTarget)).toBe(true);
    expect(result.meetsTarget).toBe(true);
  });

  it('queda sin datos cuando no hay plan', () => {
    const result = spCompliance([trace('HU 1', 5, '2026-12-01')], weeks, new Map(), '2026-12-14');

    expect(result.evaluated).toBe(false);
    expect(result.weeks).toEqual([]);
    expect(result.total.percentage).toBeNull();
    expect(result.meetsTarget).toBe(true);
  });
});
