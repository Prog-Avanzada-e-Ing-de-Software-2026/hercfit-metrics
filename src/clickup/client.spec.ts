import { describe, expect, it } from 'vitest';
import { isStoryTask } from './client.js';
import { settings } from '../config.js';

const taskTypeField = {
  id: settings.clickup.taskTypeFieldId,
  name: 'Tipo de Tarea',
  type: 'drop_down',
  value: settings.clickup.storyOptionIndex,
};

function task(name: string, value: unknown = null) {
  const base = { id: name, name };
  if (value === null) return base;
  return { ...base, custom_fields: [{ ...taskTypeField, value }] };
}

describe('deteccion de historias de usuario', () => {
  it('usa el campo Tipo de Tarea cuando esta presente', () => {
    expect(isStoryTask(task('Cualquier tarea', settings.clickup.storyOptionIndex))).toBe(true);
    expect(isStoryTask(task('Cualquier tarea', 5))).toBe(false);
  });

  it('acepta una tarjeta nombrada HU aunque el campo tenga otro tipo', () => {
    expect(isStoryTask(task('HU 30 - Consultar nómina de profesores', 5))).toBe(true);
    expect(isStoryTask(task('HU 31 - Reactivar profesor', 5))).toBe(true);
  });

  it('usa el nombre cuando la tarjeta no tiene el campo', () => {
    expect(isStoryTask(task('HU 3 - Consultar plan'))).toBe(true);
    expect(isStoryTask(task('Plan de pruebas'))).toBe(false);
  });
});
