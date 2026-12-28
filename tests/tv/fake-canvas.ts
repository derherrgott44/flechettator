import { vi } from 'vitest';

/**
 * Remplace le dessin sur `<canvas>`, absent de jsdom, par un contexte qui
 * accepte tout sans rien dessiner. `available: false` : navigateur qui ne sait
 * pas dessiner. Annulé par `vi.restoreAllMocks()`.
 */
export function fakeCanvas(available = true): void {
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (values, key) => (key in values ? values[key] : () => (/Gradient$/.test(String(key)) ? gradient : undefined)),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    (available ? ctx : null) as unknown as null,
  );
}

/** Forme remplie dans un `<canvas>` : couleur, et repère du personnage auquel elle appartient. */
export interface Fill {
  color: unknown;
  /** Origine horizontale du repère, et son échelle : négative s'il est retourné. */
  x: number;
  scale: number;
}

/**
 * Comme {@link fakeCanvas}, en notant dans la liste renvoyée chaque forme remplie
 * et le repère où elle l'est (rotations ignorées).
 */
export function recordFills(): Fill[] {
  const fills: Fill[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    let frame = { x: 0, scale: 1 };
    const saved: (typeof frame)[] = [];
    const methods: Record<string | symbol, unknown> = {
      save: () => saved.push({ ...frame }),
      restore: () => (frame = saved.pop()!),
      translate: (x: number) => (frame.x += x * frame.scale),
      scale: (x: number) => (frame.scale *= x),
      fill: () => fills.push({ color: values.fillStyle, ...frame }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
    };
    const values: Record<string | symbol, unknown> = {};
    return new Proxy(values, {
      get: (_, key) => methods[key] ?? values[key] ?? (() => {}),
    }) as unknown as null;
  });
  return fills;
}
