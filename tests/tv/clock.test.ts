import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClockSettings } from '../../src/clock/types';
import type { SavedClock } from '../../src/storage';
import { TV_PROTOCOL } from '../../src/tv/protocol';
import { type TvScreen, createTvScreen } from '../../src/tv/screens';
import type { Dart } from '../../src/x01/types';
import { fakeAnimate, removeFakeAnimate } from './fake-animate';
import { fakeCanvas } from './fake-canvas';

let root: HTMLElement;
let tv: TvScreen;
const COLORS = ['#ff5a68', '#4da3ff', '#ffb52e'];
const dart = (segment: number, multiplier: Dart['multiplier'] = 1): Dart => ({ kind: 'dart', segment, multiplier });
const game = (log: Dart[], settings: Partial<ClockSettings> = {}): SavedClock => ({
  v: 5,
  game: 'clock',
  players: ['Tom', 'Léa', 'Zoé'],
  settings: { fast: false, bull: false, ...settings },
  log,
});
const show = (saved: SavedClock, live = false): void => tv.show({ t: 'state', v: TV_PROTOCOL, game: saved, live, noel: false });
const texts = (selector: string) => [...root.querySelectorAll(selector)].map((el) => el.textContent);
const zones = () => [...root.querySelectorAll('.tv-clock-zone')].map((el) => el.getAttribute('fill'));
const won = () => root.querySelector('.tv-clock-won')?.textContent;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 5, 1) });
  fakeCanvas();
  document.body.innerHTML = '<main></main>';
  root = document.querySelector('main')!;
  tv = createTvScreen(root);
  tv.setLink('connected');
});

afterEach(() => {
  removeFakeAnimate();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('Tour de l’horloge sur la télé', () => {
  it('allume le numéro de chacun, celui du joueur actif devant', () => {
    show(game([dart(1), dart(0)], { fast: true, starts: [1, 5, 5] }));
    expect(texts('.tv-game, .tv-tag')).toEqual(['Tour de l’horloge', 'Double 2 · Triple 3', 'Handicap']);
    expect(zones().at(-1)).toBe(COLORS[0]);
    expect([...zones()].sort()).toEqual([...COLORS].sort());
    expect(texts('.tv-target-number.on').sort()).toEqual(['2', '5']);
    expect(texts('.tv-score')).toEqual(['2', '5', '5']);
    expect([...root.querySelectorAll('.current .tv-clock-darts i')].map((el) => el.className)).toEqual(['touched', 'missed', '']);
  });

  it('la 3e fléchette vole avant de passer la main', () => {
    fakeAnimate();
    const log = [dart(1), dart(0)];
    show(game(log));
    show(game([...log, dart(2)]), true);
    expect(root.querySelector('.tv-dart')).not.toBeNull();
    vi.advanceTimersByTime(5000);
    expect(root.querySelector('.tv-dart')).toBeNull();
    expect(root.querySelector('.current .tv-name')!.textContent).toBe('Léa');
    expect(texts('.tv-score')).toEqual(['3', '1', '1']);
  });

  const almost = [15, 16, 17, 0, 0, 0, 0, 0, 0, 18, 19].map((n) => dart(n));
  const starts = { starts: [15, 1, 1] };

  it('victoire : « Midi pile », puis l’écran final sans autre animation', () => {
    fakeAnimate();
    show(game(almost, starts));
    show(game([...almost, dart(20)], starts), true);
    vi.advanceTimersByTime(2500);
    expect(won()).toBe('Tom a gagné !');
    vi.advanceTimersByTime(6000);
    expect(won()).toBeUndefined();
    expect(texts('.tv-winner')).toEqual(['Tom']);
    expect(texts('.tv-final-score')).toEqual(['✓', '1', '1']);
    expect(root.querySelector('.tv-celebration')).toBeNull();
  });

  it('« Corriger » pendant « Midi pile » l’arrête et rend la partie', () => {
    fakeAnimate();
    show(game(almost, starts));
    show(game([...almost, dart(20)], starts), true);
    vi.advanceTimersByTime(2500);
    show(game(almost, starts));
    vi.advanceTimersByTime(6000);
    expect(won()).toBeUndefined();
    expect(root.querySelector('.tv-victory')).toBeNull();
    expect(texts('.tv-score')).toEqual(['20', '1', '1']);
  });

  it('« Corriger » après la victoire, puis la même fléchette : « Midi pile » se rejoue', () => {
    fakeAnimate();
    const over = game([...almost, dart(20)], starts);
    show(game(almost, starts));
    for (let i = 0; i < 2; i++) {
      show(over, true);
      vi.advanceTimersByTime(2500);
      expect(won()).toBe('Tom a gagné !');
      vi.advanceTimersByTime(6000);
      expect(texts('.tv-winner')).toEqual(['Tom']);
      show(game(almost, starts));
    }
  });

  it('numéro touché : la couleur ne passe au suivant qu’un moment après l’impact', () => {
    fakeAnimate();
    show(game([]));
    show(game([dart(1)]), true);
    vi.advanceTimersByTime(800);
    expect(root.querySelector('.current .touched')).not.toBeNull();
    expect(texts('.tv-target-number.on')).toEqual(['1']);
    expect(texts('.tv-score')).toEqual(['1', '1', '1']);
    vi.advanceTimersByTime(2000);
    expect(texts('.tv-score')).toEqual(['2', '1', '1']);
    expect(texts('.tv-target-number.on').sort()).toEqual(['1', '2']);
  });

  it('sans animations : directement l’écran final', () => {
    show(game([...almost, dart(20)], starts), true);
    expect(texts('.tv-winner')).toEqual(['Tom']);
  });
});
