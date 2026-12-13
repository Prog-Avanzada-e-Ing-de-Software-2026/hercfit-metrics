import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildDashboardData } from './render.js';

let dir: string | null = null;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

function report(week: number | null): string {
  return JSON.stringify({
    week: week === null ? null : { n: week, desde: '2026-12-07', hasta: '2026-12-14', activa: true, desarrollo: true },
    generatedAt: '2026-12-13T00:00:00.000Z',
  });
}

describe('datos del dashboard', () => {
  it('ordena los reportes y toma el ultimo como actual', () => {
    dir = mkdtempSync(join(tmpdir(), 'hercfit-dashboard-'));
    writeFileSync(join(dir, 'W09.json'), report(9));
    writeFileSync(join(dir, 'W03.json'), report(3));
    writeFileSync(join(dir, 'W2026-12-14.json'), report(null));

    const data = buildDashboardData(dir);
    expect(data.current.name).toBe('W09');
    expect(data.history.map((item) => item.name)).toEqual(['W03', 'W09']);
  });

  it('falla cuando no hay reportes', () => {
    dir = mkdtempSync(join(tmpdir(), 'hercfit-dashboard-'));
    expect(() => buildDashboardData(dir as string)).toThrow(/No hay reportes/);
  });
});
