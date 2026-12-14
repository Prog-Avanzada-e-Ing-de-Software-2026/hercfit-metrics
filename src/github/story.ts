/** Story number declared in a ClickUp card name, e.g. `HU 8 - Registrar entrenamiento`. */
export function storyNumberOf(name: string): number | null {
  const match = name.match(/^\s*HU\s*(\d+)/i);
  return match ? Number(match[1]) : null;
}
