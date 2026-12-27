import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { celebrate, pickCelebration, type Celebration } from '../../src/tv/celebrations';
import { fakeCanvas } from './fake-canvas';

const KINDS: Celebration[] = ['bullseye', 'fireworks', 'gold'];
/** Avec le thème de Noël, le traîneau s'ajoute aux autres. */
const NOEL_KINDS: Celebration[] = [...KINDS, 'sleigh'];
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

  it('thème de Noël : le traîneau s’ajoute, jamais deux fois de suite', () => {
    for (const last of [null, ...NOEL_KINDS]) {
      const drawn = DRAWS.map((value) => {
        localStorage.setItem('flechettator.tvCelebration', JSON.stringify(last));
        return pickCelebration(() => value, true);
      });
      expect([...new Set(drawn)].sort()).toEqual(NOEL_KINDS.filter((kind) => kind !== last).sort());
    }
  });

  it('thème coupé après un traîneau : les trois autres sont tirables', () => {
    const drawn = DRAWS.map((value) => {
      localStorage.setItem('flechettator.tvCelebration', '"sleigh"');
      return pickCelebration(() => value, false);
    });
    expect([...new Set(drawn)].sort()).toEqual(KINDS);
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

  it.each(NOEL_KINDS)('%s : « Victoire ! » et le nom pendant 7 à 8 s, puis plus rien', (kind) => {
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

  it.each(NOEL_KINDS)('%s : arrêt immédiat, sans `onEnd` ni nouvelle image', (kind) => {
    const stop = start(kind);
    vi.advanceTimersByTime(2000);
    stop();
    expect(container.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    stop();
    vi.advanceTimersByTime(LONG_ENOUGH);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it('traîneau : il traverse l’écran sur un décor ignoré des lecteurs d’écran', () => {
    start('sleigh');
    const sleigh = container.querySelector<HTMLElement>('.tv-sleigh')!;
    const x = (): number => parseFloat(/translate\(([-\d.]+)px/.exec(sleigh.style.transform)![1]);
    vi.advanceTimersByTime(100);
    const from = x();
    vi.advanceTimersByTime(4000);
    expect(x()).toBeGreaterThan(from + 900);
    for (const decor of container.querySelectorAll('.tv-noel')) expect(decor.getAttribute('aria-hidden')).toBe('true');
  });

  it.each([[960, 540], [960, 480], [1920, 1080]])('traîneau, %i × %i : tous les cadeaux se posent à l’écran, droits et sans à-coup', (width, height) => {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
    /** Cadeaux de l'image en cours : place dans le repère de l'écran et angle. */
    let gifts: { x: number; y: number; angle: number }[] = [];
    const calls = {
      clearRect: () => (gifts = []),
      translate: (x: number, y: number) => gifts.push({ x, y, angle: 0 }),
      rotate: (angle: number) => (gifts.at(-1)!.angle = angle),
    };
    const ctx = new Proxy(calls as Record<string | symbol, unknown>, { get: (all, key) => all[key] ?? (() => {}) });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as null);
    start('sleigh');
    const right = width / Math.min(width / 960, height / 540);
    let before: typeof gifts = [];
    for (let t = 0; t < 6300; t += 16) {
      vi.advanceTimersByTime(16);
      // Un cadeau de plus décale le rang des autres : image non comparée.
      const same = before.length === gifts.length;
      gifts.forEach(({ angle }, i) => {
        if (same) expect(Math.abs(angle - before[i].angle)).toBeLessThan(0.25);
      });
      before = gifts;
    }
    expect(gifts).toHaveLength(16);
    for (const { x, angle } of gifts) {
      expect(x).toBeGreaterThan(20);
      expect(x).toBeLessThan(right - 20);
      expect(Math.sin(angle)).toBeCloseTo(0);
      expect(Math.cos(angle)).toBeCloseTo(1);
    }
    const last = gifts;
    vi.advanceTimersByTime(100);
    expect(gifts).toEqual(last);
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
    for (const kind of NOEL_KINDS) start(kind);
    expect(container.childElementCount).toBe(0);
    expect(onEnd).toHaveBeenCalledTimes(NOEL_KINDS.length);
    expect(vi.getTimerCount()).toBe(0);
  });
});
