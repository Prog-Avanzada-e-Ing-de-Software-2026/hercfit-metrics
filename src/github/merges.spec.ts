import { describe, expect, it } from 'vitest';
import { declaredStories, storyNumberOf } from './merges.js';

describe('declaracion de la historia en el PR', () => {
  it('lee la linea HU con dos puntos', () => {
    expect(declaredStories('Implementa el alta\n\nHU: 8\nReglas: RN-17, RN-22')).toEqual([8]);
  });

  it('acepta la forma sin dos puntos', () => {
    expect(declaredStories('HU 3')).toEqual([3]);
  });

  it('lee varias historias declaradas en un mismo PR', () => {
    expect(declaredStories('Trazabilidad\n\nHU: 20, 21\n\nReglas: RN-27')).toEqual([20, 21]);
  });

  it('devuelve vacio cuando no se declara', () => {
    expect(declaredStories('Sin historia asociada')).toEqual([]);
    expect(declaredStories('HU: No aplica')).toEqual([]);
    expect(declaredStories(null)).toEqual([]);
  });
});

describe('numero de historia desde el nombre de la tarjeta', () => {
  it('extrae el numero del prefijo HU', () => {
    expect(storyNumberOf('HU 1 - Registrar plan de entrenamiento')).toBe(1);
    expect(storyNumberOf('HU 13 - Consultar evolucion por ejercicio')).toBe(13);
  });

  it('devuelve null para tareas que no son historias', () => {
    expect(storyNumberOf('Plan de pruebas')).toBeNull();
  });
});
