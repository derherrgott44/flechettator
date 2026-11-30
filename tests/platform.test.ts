import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepScreenOn, releaseScreen, vibrate } from '../src/platform';

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** Simule `navigator.wakeLock` ; chaque verrou obtenu est renvoyé dans `locks`. */
function fakeWakeLock(request?: () => Promise<unknown>) {
  const locks: { release: ReturnType<typeof vi.fn> }[] = [];
  const api = {
    request: vi.fn(
      request ??
        (async () => {
          const lock = { release: vi.fn(async () => {}) };
          locks.push(lock);
          return lock;
        }),
    ),
  };
  Object.defineProperty(navigator, 'wakeLock', { value: api, configurable: true });
  return { api, locks };
}

afterEach(() => {
  releaseScreen();
  delete (navigator as { wakeLock?: unknown }).wakeLock;
  delete (navigator as { vibrate?: unknown }).vibrate;
  delete (document as { visibilityState?: unknown }).visibilityState;
});

describe('vibrate', () => {
  it('ne fait rien sans API de vibration', () => {
    expect(() => vibrate()).not.toThrow();
  });

  it('vibre 30 ms par défaut', () => {
    const fn = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: fn, configurable: true });
    vibrate();
    expect(fn).toHaveBeenCalledWith(30);
  });
});

describe('maintien de l’écran allumé', () => {
  it('ne fait rien sans Wake Lock', async () => {
    await expect(keepScreenOn()).resolves.toBeUndefined();
  });

  it('avale le refus du navigateur', async () => {
    fakeWakeLock(() => Promise.reject(new Error('refusé')));
    await expect(keepScreenOn()).resolves.toBeUndefined();
  });

  it('prend le verrou, le relâche, et le reprend au retour au premier plan', async () => {
    const { api, locks } = fakeWakeLock();
    await keepScreenOn();
    expect(api.request).toHaveBeenCalledWith('screen');

    setVisibility('visible');
    await Promise.resolve();
    expect(api.request).toHaveBeenCalledTimes(2);

    releaseScreen();
    expect(locks.at(-1)!.release).toHaveBeenCalled();
    setVisibility('visible');
    await Promise.resolve();
    expect(api.request).toHaveBeenCalledTimes(2);
  });

  it('relâche le verrou tenu quand on le redemande', async () => {
    const { api, locks } = fakeWakeLock();
    await keepScreenOn();
    await keepScreenOn();
    expect(api.request).toHaveBeenCalledTimes(2);
    expect(locks[0].release).toHaveBeenCalled();
    expect(locks[1].release).not.toHaveBeenCalled();

    releaseScreen();
    expect(locks[1].release).toHaveBeenCalled();
  });
});
