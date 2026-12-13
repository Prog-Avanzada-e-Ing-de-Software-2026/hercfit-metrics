import { describe, expect, it } from 'vitest';
import { activeDaysBetween, isActiveDay, reportWeek, weekOf } from './calendar.js';

describe('calendario del proyecto', () => {
  it('no cuenta las semanas sin actividad como dias activos', () => {
    // Semanas 4 a 7 (02/11 a 30/11): pausa por indisponibilidad del equipo.
    expect(activeDaysBetween('2026-11-02', '2026-11-30')).toBe(0);
  });

  it('cuenta dias activos dentro de la semana de desarrollo', () => {
    expect(activeDaysBetween('2026-11-30', '2026-12-07')).toBe(7);
  });

  it('marca como inactivas las semanas sin actividad', () => {
    for (const date of ['2026-11-04', '2026-11-11', '2026-11-18', '2026-11-25']) {
      expect(weekOf(date)?.activa).toBe(false);
      expect(isActiveDay(date)).toBe(false);
    }
  });

  it('identifica las semanas de desarrollo', () => {
    expect(weekOf('2026-12-01')?.desarrollo).toBe(true);
    expect(weekOf('2026-12-10')?.desarrollo).toBe(true);
    expect(weekOf('2026-10-28')?.desarrollo).toBe(false);
    expect(weekOf('2026-11-04')?.desarrollo).toBe(false);
  });

  it('reporta la ultima semana el dia de cierre del proyecto', () => {
    expect(reportWeek('2026-12-10')?.n).toBe(9);
    expect(reportWeek('2026-12-14')?.n).toBe(9);
    expect(reportWeek('2026-12-15')).toBeNull();
  });

  it('devuelve cero si el rango esta invertido', () => {
    expect(activeDaysBetween('2026-11-20', '2026-11-06')).toBe(0);
  });
});
