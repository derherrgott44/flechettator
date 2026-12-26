import { vi } from 'vitest';

/**
 * Remplace le dessin sur `<canvas>`, absent de jsdom, par un contexte qui
 * accepte tout sans rien dessiner. `available: false` : navigateur qui ne sait
 * pas dessiner. Annulé par `vi.restoreAllMocks()`.
 */
export function fakeCanvas(available = true): void {
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get: (values, key) => (key in values ? values[key] : () => {}),
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    (available ? ctx : null) as unknown as null,
  );
}
