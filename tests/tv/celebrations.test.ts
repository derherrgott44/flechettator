import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { celebrate, pickCelebration, type Celebration } from '../../src/tv/celebrations';
import { fakeCanvas } from './fake-canvas';

const KINDS: Celebration[] = ['bullseye', 'fireworks', 'gold'];
/** Valeurs de `random` qui couvrent tous les choix, bornes comprises. */
const DRAWS = [0, 0.2, 0.4, 0.6, 0.8, 0.999];
/** Durée au bout de laquelle toute animation est finie (ms). */
const LONG_ENOUGH = 9000;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('tirage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('les trois sont tirables la première fois', () => {
    const drawn = DRAWS.map((value) => {
      localStorage.clear();
      return pickCelebration(() => value);
    });
    expect([...new Set(drawn)].sort()).toEqual(KINDS);
  });

  it('après chacune, les deux autres et jamais la même', () => {
    for (const last of KINDS) {
      const drawn = DRAWS.map((value) => {
        localStorage.setItem('flechettator.tvCelebration', JSON.stringify(last));
        return pickCelebration(() => value);
      });
      expect([...new Set(drawn)].sort()).toEqual(KINDS.filter((kind) => kind !== last));
    }
  });

  it('la dernière est mémorisée pour la page suivante ; valeur inconnue ignorée', () => {
    localStorage.setItem('flechettator.tvCelebration', '"inconnue"');
    const kind = pickCelebration(() => 0);
    expect(KINDS).toContain(kind);
    expect(JSON.parse(localStorage.getItem('flechettator.tvCelebration')!)).toBe(kind);
  });

  it('stockage indisponible : jamais deux fois de suite non plus', () => {
    for (const method of ['getItem', 'setItem'] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException('refusé', 'SecurityError');
      });
    }
    let last = pickCelebration(() => 0);
    for (const value of [...DRAWS, ...DRAWS]) {
      const next = pickCelebration(() => value);
      expect(next).not.toBe(last);
      last = next;
    }
  });
});

describe('animation', () => {
  let container: HTMLElement;
  let onEnd: ReturnType<typeof vi.fn<() => void>>;

  const start = (kind: Celebration, name = 'Léa'): (() => void) =>
    celebrate(container, { kind, name, color: '#3ecf8e', onEnd });

  beforeEach(() => {
    vi.useFakeTimers();
    fakeCanvas();
    document.body.innerHTML = '<main></main>';
    container = document.querySelector('main')!;
    onEnd = vi.fn<() => void>();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(KINDS)('%s : « Victoire ! » et le nom pendant 7 à 8 s, puis plus rien', (kind) => {
    start(kind, '<b>x</b>');
    expect(container.querySelector('.tv-celebration-text')!.textContent).toBe('Victoire !<b>x</b>');
    vi.advanceTimersByTime(6900);
    expect(container.childElementCount).toBe(1);
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1300);
    expect(container.childElementCount).toBe(0);
    expect(onEnd).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(LONG_ENOUGH);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(KINDS)('%s : arrêt immédiat, sans `onEnd` ni nouvelle image', (kind) => {
    const stop = start(kind);
    vi.advanceTimersByTime(2000);
    stop();
    expect(container.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    stop();
    vi.advanceTimersByTime(LONG_ENOUGH);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('arrêt après la fin : sans effet', () => {
    const stop = start('gold');
    vi.advanceTimersByTime(LONG_ENOUGH);
    stop();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['canvas indisponible', () => fakeCanvas(false)],
    ['animations réduites', () => vi.stubGlobal('matchMedia', () => ({ matches: true }))],
  ])('%s : fin immédiate, rien d’affiché', (_, prepare) => {
    prepare();
    start('fireworks');
    expect(container.childElementCount).toBe(0);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
