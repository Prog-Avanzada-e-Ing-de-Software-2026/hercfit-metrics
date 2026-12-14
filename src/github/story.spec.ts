import { describe, expect, it } from 'vitest';
import { storyNumberOf } from './story.js';

describe('numero de historia desde el nombre de la tarjeta', () => {
  it('extrae el numero del prefijo HU', () => {
    expect(storyNumberOf('HU 1 - Registrar plan de entrenamiento')).toBe(1);
    expect(storyNumberOf('HU 13 - Consultar evolucion por ejercicio')).toBe(13);
  });

  it('devuelve null para tareas que no son historias', () => {
    expect(storyNumberOf('Plan de pruebas')).toBeNull();
  });
});
