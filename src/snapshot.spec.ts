import { describe, expect, it } from 'vitest';
import { applyStartFallbacks } from './snapshot.js';
import type { StoryTrace } from './types.js';

function trace(name: string, inProgressAt: string | null): StoryTrace {
  return {
    id: name,
    name,
    points: 1,
    status: 'complete',
    readyAt: null,
    inProgressAt,
    doneAt: '2026-12-06',
  };
}

describe('inicio de respaldo desde el primer commit', () => {
  it('usa el commit solo cuando no hay snapshot de In Progress', () => {
    const starts = new Map([[1, '2026-12-03']]);
    const { traces, applied } = applyStartFallbacks(
      [trace('HU 1 - Registrar plan', null), trace('HU 3 - Consultar plan', '2026-12-01')],
      starts,
    );
    expect(traces[0]!.inProgressAt).toBe('2026-12-03');
    expect(traces[1]!.inProgressAt).toBe('2026-12-01');
    expect(applied).toBe(1);
  });

  it('no inventa un inicio si la HU no tiene commit registrado', () => {
    const { traces, applied } = applyStartFallbacks(
      [trace('HU 22 - Consultar mis alumnos', null)],
      new Map(),
    );
    expect(traces[0]!.inProgressAt).toBeNull();
    expect(applied).toBe(0);
  });
});
