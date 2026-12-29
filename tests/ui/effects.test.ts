import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import type { Mark } from '../../src/cricket/types';
import { saveGame, saveX01Game, saveX01Preferences, loadX01Preferences } from '../../src/storage';
import { navigate } from '../../src/ui/router';
import type { X01Entry } from '../../src/x01/types';

/** Effets joués : jsdom n'anime rien, leur fin est déclenchée à la main. */
let played: { el: Element; animation: { onfinish?: () => void; cancel(): void } }[];

const $ = <T extends HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const animated = (selector: string): Element[] => played.map(({ el }) => el).filter((el) => el.matches(selector));
/** Termine tous les effets joués sur `selector`. */
const finish = (selector: string): void => {
  for (const { animation } of played.filter(({ el }) => el.matches(selector))) animation.onfinish?.();
};

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-06-15T12:00') });
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  played = [];
  Element.prototype.animate = function (this: Element) {
    const animation = { cancel() {} };
    played.push({ el: this, animation });
    return animation as Animation;
  };
});
afterEach(() => {
  navigate('home');
  delete (Element.prototype as { animate?: unknown }).animate;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('réactions du 301', () => {
  const start = (log: X01Entry[] = [], left = 301): void => {
    saveX01Preferences({ ...loadX01Preferences(), input: 'dart' });
    saveX01Game({ players: ['Tom', 'Léa'], settings: { start: left, doubleIn: false, doubleOut: false }, log });
    navigate('game');
  };
  const key = (segment: string): void => $(`.segment[data-segment="${segment}"]`).click();
  const triple20 = (): void => {
    $('.modifier[data-multiplier="3"]').click();
    key('20');
  };

  it('fléchette : la touche rebondit, le score qui resterait défile', () => {
    start();
    key('20');
    expect(animated('.segment')).toHaveLength(1);
    expect($('.x01-projected').textContent).toBe('301');
    expect($('.x01-darts').textContent).toBe('20 · – · –');
    vi.advanceTimersByTime(500);
    expect($('.x01-projected').textContent).toBe('281');
    finish('.x01-dart');
    expect($('.x01-dart')).toBeNull();
    expect($('.x01-darts').textContent).toBe('20 · – · –');
  });

  it('« Corriger » pendant le défilement affiche le bon score', () => {
    start();
    key('20');
    vi.advanceTimersByTime(100);
    $('#undo').click();
    expect($('.x01-projected').textContent).toBe('301');
    vi.advanceTimersByTime(1000);
    expect($('.x01-projected').textContent).toBe('301');
    expect($('.x01-darts').textContent).toBe('– · – · –');
  });

  it('fin de volée : « reste » descend ; à la fermeture, la main passe', () => {
    start();
    key('20');
    $('.end-volley').click();
    expect($('.volley-message-remaining').textContent).toBe('reste 301');
    expect($('.volley-status').textContent).toContain('reste 281');
    vi.advanceTimersByTime(1000);
    expect($('.volley-message-remaining').textContent).toBe('reste 281');
    expect(animated('.x01-player')).toHaveLength(0);
    vi.advanceTimersByTime(1000);
    expect($('.volley-message')).toBeNull();
    expect(animated('.x01-player')).toEqual([$('.x01-player.active')]);
  });

  it('180 : 60, 120, puis 180 et des éclats, pendant 3 secondes', () => {
    start();
    triple20();
    triple20();
    triple20();
    const score = (): string | null => $('.volley-message-score').textContent;
    expect(score()).toBe('60');
    vi.advanceTimersByTime(400);
    expect(score()).toBe('120');
    vi.advanceTimersByTime(450);
    expect(score()).toBe('180 !');
    expect(document.querySelectorAll('.volley-message > .effect').length).toBeGreaterThan(20);
    vi.advanceTimersByTime(2100);
    expect($('.volley-message')).not.toBeNull();
    vi.advanceTimersByTime(100);
    expect($('.volley-message')).toBeNull();
  });

  it('100 : félicitations et éclats', () => {
    start();
    triple20();
    key('20');
    key('20');
    expect($('.volley-message-praise').textContent).toBe('Bravo !');
    vi.advanceTimersByTime(300);
    expect(document.querySelectorAll('.volley-message > .effect')).toHaveLength(18);
  });

  it('0, 0, 0 : une boule de foin traverse l’écran', () => {
    start();
    for (let i = 0; i < 3; i++) key('0');
    expect($('.volley-message > .effect > svg')).not.toBeNull();
    vi.advanceTimersByTime(2599);
    expect($('.volley-message')).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect($('.volley-message')).toBeNull();
  });

  it('bust : le mot pend, « reste » ne défile pas', () => {
    start([], 30);
    triple20();
    expect($('.volley-message-score').textContent).toBe('Bust !');
    expect($('.volley-message-remaining').textContent).toBe('reste 30');
    expect(animated('.volley-message-score')).toHaveLength(1);
  });

  it('animations réduites : tout s’affiche d’emblée', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    start();
    triple20();
    expect($('.x01-projected').textContent).toBe('241');
    triple20();
    triple20();
    expect($('.volley-message-score').textContent).toBe('180 !');
    expect($('.volley-message-remaining').textContent).toBe('reste 121');
    vi.advanceTimersByTime(2000);
    expect($('.volley-message')).toBeNull();
    expect(played).toHaveLength(0);
  });
});

describe('réactions du Cricket', () => {
  const marks = (...entries: [player: number, target: number][]): Mark[] =>
    entries.map(([player, target]) => ({ player, target }) as Mark);
  const start = (log: Mark[], variant: 'standard' | 'cutthroat' = 'standard'): void => {
    saveGame({ players: ['Tom', 'Léa'], log, numbers: classicNumbers(), variant });
    navigate('game');
  };
  const cell = (player: number, target: number): HTMLElement =>
    $(`.cell[data-player="${player}"][data-target="${target}"]`);
  const score = (player: number): HTMLElement => $(`.score[data-player="${player}"]`);

  it('la marque est dessinée : un trait, deux, puis le rond', () => {
    start([]);
    const strokes = (): number => cell(0, 20).querySelectorAll('.mark > *').length;
    expect(strokes()).toBe(0);
    for (const count of [1, 2, 3]) {
      cell(0, 20).click();
      expect(strokes()).toBe(count);
    }
    $('#undo').click();
    expect(strokes()).toBe(2);
  });

  it('3ᵉ marque : le cachet s’abat, puis des éclats', () => {
    start(marks([0, 20], [0, 20]));
    cell(0, 20).click();
    expect(animated('svg.mark')).toHaveLength(1);
    finish('svg.mark');
    expect(document.querySelectorAll('.game > .effect')).toHaveLength(12);
    expect(animated('.dead th')).toHaveLength(0);
  });

  it('points : « +20 » s’envole, le total défile à l’arrivée', () => {
    start(marks([0, 20], [0, 20], [0, 20]));
    cell(0, 20).click();
    expect($('.effect-text').textContent).toBe('+20');
    expect(score(0).textContent).toBe('0');
    finish('.effect-text');
    expect($('.effect-text')).toBeNull();
    vi.advanceTimersByTime(900);
    expect(score(0).textContent).toBe('20');
  });

  it('Cut Throat : les points volent vers l’adversaire', () => {
    start(marks([0, 20], [0, 20], [0, 20]), 'cutthroat');
    cell(0, 20).click();
    vi.advanceTimersByTime(900);
    expect([score(0).textContent, score(1).textContent]).toEqual(['0', '20']);
  });

  it('points à la suite : le total final est juste', () => {
    start(marks([0, 20], [0, 20], [0, 20]));
    cell(0, 20).click();
    vi.advanceTimersByTime(200);
    cell(0, 20).click();
    vi.advanceTimersByTime(900);
    expect(score(0).textContent).toBe('40');
  });

  it('numéro fermé par tous : la ligne s’éteint case par case', () => {
    start(marks([0, 20], [0, 20], [0, 20], [1, 20], [1, 20]));
    cell(1, 20).click();
    expect(animated('.dead th')).toHaveLength(1);
    // La case touchée rebondit aussi.
    expect(animated('.dead .cell')).toHaveLength(3);
  });
});
