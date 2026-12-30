import { afterEach, describe, expect, it, vi } from 'vitest';
import { TAP_VIBRATION_MS, keepScreenOn, releaseScreen, vibrate, vibrateOnTap } from '../src/platform';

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

describe('vibrateOnTap', () => {
  it('chaque bouton vibre une fois ; une touche de jeu refusée ou un toucher ignoré, non', () => {
    const spy = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: spy, configurable: true });
    document.body.innerHTML =
      '<button id="a"><span>A</span></button><button id="b"></button><button id="c" class="cell"></button><button id="d" disabled></button><button id="f"></button><label><input type="checkbox">Case</label><p>Texte</p>';
    vibrateOnTap(document);
    const tap = (selector: string): unknown[] => {
      spy.mockClear();
      document.querySelector<HTMLElement>(selector)!.click();
      return spy.mock.calls.flat();
    };
    document.querySelector('#b')!.addEventListener('click', () => vibrate(200));
    document.querySelector('#f')!.addEventListener('click', (event) => event.preventDefault());
    expect(tap('#a span')).toEqual([TAP_VIBRATION_MS]);
    expect(tap('#b')).toEqual([200]);
    expect(tap('label')).toEqual([TAP_VIBRATION_MS]);
    for (const silent of ['#c', '#d', '#f', 'p']) expect(tap(silent)).toEqual([]);
  });
});
