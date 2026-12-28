import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { showDraw } from '../../src/tv/draw';
import type { DrawMessage } from '../../src/tv/protocol';
import { REVEAL_MS } from '../../src/ui/draw';

const NAMES = ['Léa', 'Tom', 'Maximilien', 'Zoé'];
const ORDER = [2, 0, 3, 1];
const COLORS = ['red', 'blue', 'orange', 'green', 'violet', '#f27fc8'];
/** Durée au bout de laquelle le mélange est fini, pause comprise (ms). */
const SHUFFLE_MS = 2600;
/** Écart simulé entre deux lignes (px) : jsdom ne calcule pas la mise en page. */
const ROW_PX = 100;

let root: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<main></main>';
  root = document.querySelector('main')!;
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    return [...(this.parentElement?.children ?? [])].indexOf(this) * ROW_PX;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function show(phase: DrawMessage['phase'], players = NAMES, order = ORDER): () => void {
  return showDraw(root, { t: 'draw', players, order, phase }, COLORS);
}

function texts(selector: string): (string | null)[] {
  return [...root.querySelectorAll(selector)].map((el) => el.textContent);
}

/** Noms de haut en bas, déplacements compris. */
function visibleOrder(): (string | null)[] {
  return [...root.querySelectorAll<HTMLElement>('.tv-draw-row')]
    .map((row, i) => ({
      name: row.querySelector('.tv-draw-name')!.textContent,
      top: i * ROW_PX + Number(/translateY\((-?\d+)px\)/.exec(row.style.transform)?.[1] ?? 0),
    }))
    .sort((a, b) => a.top - b.top)
    .map(({ name }) => name);
}

describe('mélange', () => {
  it('noms sans numéro ni couleur, qui s’échangent puis s’arrêtent sur l’ordre tiré', async () => {
    show('shuffle');
    expect(texts('h1')).toEqual(['Tirage au sort…']);
    expect(texts('.tv-draw-name')).toEqual(NAMES);
    expect(texts('.tv-draw-rank')).toEqual(['', '', '', '']);
    expect(root.querySelector<HTMLElement>('.tv-draw-row')!.style.getPropertyValue('--color')).toBe('');
    expect(root.querySelector('.tv-draw-bar')!.childElementCount).toBe(0);
    expect(visibleOrder()).not.toEqual(NAMES);
    await vi.advanceTimersByTimeAsync(SHUFFLE_MS);
    expect(visibleOrder()).toEqual(ORDER.map((i) => NAMES[i]));
    // La suite vient du téléphone : ni annonce ni minuterie ici.
    expect(texts('h1')).toEqual(['Tirage au sort…']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([0, 1000, 2300])('arrêté après %i ms : tout est retiré, minuteries comprises', async (ms) => {
    const stop = show('shuffle');
    await vi.advanceTimersByTimeAsync(ms);
    stop();
    expect(root.childElementCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('ordre de jeu', () => {
  function expectOrder(names: string[]): void {
    expect(texts('h1')).toEqual(['Ordre de jeu']);
    expect(texts('.tv-draw-name')).toEqual(names);
    expect(texts('.tv-draw-rank')).toEqual(names.map((_, i) => String(i + 1)));
    const rows = [...root.querySelectorAll<HTMLElement>('.tv-draw-row')];
    expect(rows.map((row) => row.style.getPropertyValue('--color'))).toEqual(COLORS.slice(0, names.length));
  }

  it.each([
    [NAMES.slice(0, 2), [1, 0]],
    [NAMES.slice(0, 3), [1, 2, 0]],
    [NAMES, ORDER],
    [[...NAMES, 'Bernadette', 'Christophe'], [5, 2, 0, 4, 3, 1]],
  ])('numéros et couleurs par position : %j, ordre %j', (players, order) => {
    const stop = show('reveal', players, order);
    expectOrder(order.map((i) => players[i]));
    expect(root.querySelector<HTMLElement>('.tv-draw-bar > div')!.style.animationDuration).toBe(`${REVEAL_MS}ms`);
    expect(vi.getTimerCount()).toBe(0);
    stop();
    expect(root.childElementCount).toBe(0);
  });

  it('animations réduites : ordre affiché dès le début du mélange', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    show('shuffle');
    expectOrder(ORDER.map((i) => NAMES[i]));
    expect(vi.getTimerCount()).toBe(0);
  });
});

it.each([1, 4, 5, 6])('%i joueur(s) : le nombre de lignes fixe leur taille, dès le mélange', (count) => {
  const players = Array.from({ length: count }, (_, i) => `J${i + 1}`);
  for (const phase of ['shuffle', 'reveal'] as const) {
    const stop = show(phase, players, players.map((_, i) => i));
    expect(root.querySelectorAll('.tv-draw-row')).toHaveLength(count);
    expect(root.querySelector('.tv-draw-list')!.className).toBe(`tv-draw-list count-${count}`);
    stop();
  }
});

it('un nom contenant du HTML est affiché tel quel', () => {
  for (const phase of ['shuffle', 'reveal'] as const) {
    const stop = show(phase, ['<b>x</b>', 'Tom'], [0, 1]);
    expect(texts('.tv-draw-name')).toEqual(['<b>x</b>', 'Tom']);
    expect(root.querySelector('b')).toBeNull();
    stop();
  }
});
