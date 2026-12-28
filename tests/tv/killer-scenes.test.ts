import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeKiller } from '../../src/killer/engine';
import type { KillerLives, KillerSettings, KillerState } from '../../src/killer/types';
import { killerBody } from '../../src/tv/killer';
import { createStage, type Cue, type KillerMoment, type SceneInfo } from '../../src/tv/killer-show';
import { scenes } from '../../src/tv/killer-scenes/index';
import type { SceneStage } from '../../src/tv/killer-scenes/stage';
import { fakeAnimate, removeFakeAnimate, type FakeAnimation } from './fake-animate';
import { fakeCanvas } from './fake-canvas';

const NAMES = ['Léa', '<b>Tom</b>', 'Maximilien', 'Zoé', 'Bernadette-Loup', 'Christophe'];
const NUMBERS = [8, 15, 3, 19, 11, 6];
/** Moment où tous les rouleaux du tirage doivent être arrêtés : le téléphone ouvre la partie à 4 s (ms). */
const DRAWN_MS = 3600;

let started: FakeAnimation[];
let view: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  fakeCanvas();
  started = fakeAnimate();
  document.body.innerHTML = '<div></div>';
  view = document.querySelector('div')!;
});

afterEach(() => {
  removeFakeAnimate();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

interface Show {
  stage: SceneStage;
  body: HTMLElement;
  cue: Cue;
}

/**
 * Pose les cartes telles qu'au début d'une animation du moment `moment` et
 * ouvre sa scène, sans la jouer. La cible est le dernier joueur, celui qui
 * lance le premier ; une erreur de la scène fait échouer le test.
 */
function open(moment: KillerMoment, count: number, lives: KillerLives): Show {
  const settings: KillerSettings = { lives, doublesOnly: false };
  const state: KillerState = computeKiller(NUMBERS.slice(0, count), settings, []);
  const alone = moment === 'self' || moment === 'killer' || moment === 'draw';
  const target = alone ? 0 : count - 1;
  if (moment === 'draw') state.current = -1;
  else state.players[0].killer = moment !== 'killer';
  // L'élimination se joue sur l'état d'après : la carte de la victime est déjà K.O.
  if (moment === 'out') Object.assign(state.players[target], { lives: 0, killer: true });
  const body = killerBody(NAMES.slice(0, count), state, settings);
  view.replaceChildren(body);
  const { ms } = Object.values(scenes).find((scene) => scene.moment === moment)!;
  const stage = createStage(view, body, ms, (error) => {
    throw error;
  });
  return { stage, body, cue: { moment, player: 0, target, lost: moment === 'killer' ? 0 : 3, lives } };
}

const CASES = [2, 3, 4, 5, 6].flatMap((count) => [3, 5].map((lives) => [count, lives as KillerLives] as const));

describe.each(Object.entries(scenes))('%s', (_, scene: SceneInfo) => {
  it.each(CASES)('%i joueurs, %i vies : jouée sans erreur, cartes rendues à tout instant', (count, lives) => {
    for (const elapsed of [0, scene.ms / 2, scene.ms]) {
      const { stage, body, cue } = open(scene.moment, count, lives);
      const before = body.outerHTML;
      scene.play(stage, cue);
      for (let t = 0; t < elapsed; t += 50) vi.advanceTimersByTime(50);
      stage.stop();
      expect(stage.layer.childElementCount).toBe(0);
      expect(view.children).toHaveLength(1);
      expect(body.outerHTML).toBe(before);
      expect(started.filter((a) => a.state === 'running')).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it('dessine quelque chose, et un nom contenant du HTML reste du texte', () => {
    const { stage, cue } = open(scene.moment, 2, 5);
    // La cible, à 2 joueurs, est celui dont le nom contient du HTML.
    scene.play(stage, cue);
    let most = 0;
    for (let t = 0; t < scene.ms; t += 50) {
      most = Math.max(most, stage.layer.childElementCount);
      expect(stage.layer.querySelector('b')).toBeNull();
      vi.advanceTimersByTime(50);
    }
    expect(most).toBeGreaterThan(0);
    stage.stop();
  });
});

describe('durées et plein écran', () => {
  it.each<[string, KillerMoment, number, boolean]>([
    ['slotMachine', 'draw', 4000, true],
    ['stamp', 'killer', 1500, true],
    ['dart', 'attack', 1500, false],
    ['dizzy', 'self', 1900, false],
    ['shatter', 'out', 4100, true],
    ['versus', 'duel', 2500, true],
  ])('%s', (name, moment, ms, fullscreen) => {
    expect(scenes[name]).toMatchObject({ moment, ms, fullscreen });
  });
});

describe('tirage des numéros', () => {
  it.each([2, 3, 4, 5, 6])('%i joueurs : numéro caché jusqu’à l’arrêt de son rouleau, tous arrêtés à temps', (count) => {
    const { stage, cue } = open('draw', count, 5);
    const numbers = stage.cards.map((card) => card.querySelector<HTMLElement>('.tv-card-number')!);
    const hidden = (): boolean[] => numbers.map((el) => el.style.opacity === '0');
    scenes.slotMachine.play(stage, cue);
    expect(hidden()).toEqual(numbers.map(() => true));
    // Une bande par rouleau, animée du début à son arrêt.
    const reels = started.slice(0, count);
    for (let t = 0; t < DRAWN_MS; t += 10) {
      expect(hidden()).toEqual(reels.map((reel) => t < reel.duration));
      vi.advanceTimersByTime(10);
    }
    expect(hidden()).toEqual(numbers.map(() => false));
    reels.forEach((reel, player) => expect(reel.target.textContent!.split('\n').at(-1)).toBe(String(NUMBERS[player])));
    stage.stop();
  });
});

describe('attaque ou touche sur soi, 3 cœurs perdus', () => {
  const hits = Object.entries(scenes).filter(([, { moment }]) => moment === 'attack' || moment === 'self');

  it.each(hits)('%s : tout est retombé avant la fin', (_, scene) => {
    const { stage, cue } = open(scene.moment, 6, 5);
    scene.play(stage, cue);
    vi.advanceTimersByTime(scene.ms - 1);
    expect(stage.cards[cue.target].querySelectorAll('.tv-heart.lost')).toHaveLength(3);
    expect(started.filter((a) => a.state === 'running')).toEqual([]);
    stage.stop();
  });
});

describe('cœurs brisés près de la fin d’une scène', () => {
  it('resserrés, et tombés à temps', () => {
    const { stage } = open('attack', 6, 5);
    const { ms } = scenes.dart;
    stage.loseHearts(5, 5, 3, ms - 400);
    vi.advanceTimersByTime(ms - 1);
    expect(stage.cards[5].querySelectorAll('.tv-heart.lost')).toHaveLength(3);
    expect(started).toHaveLength(6);
    expect(started.filter((a) => a.state === 'running')).toEqual([]);
    stage.stop();
  });
});

describe('élimination', () => {
  const eliminations = Object.entries(scenes).filter(([, { moment }]) => moment === 'out');

  it.each(eliminations)('%s : finit par le nom du joueur et « K.O. »', (_, scene) => {
    const { stage, cue } = open('out', 5, 5);
    scene.play(stage, cue);
    vi.advanceTimersByTime(scene.ms - 700);
    const texts = [...stage.layer.children].map((el) => el.textContent);
    expect(texts).toContain('Bernadette-Loup');
    expect(texts).toContain('K.O.');
    stage.stop();
  });

  it('la carte qui tombe est celle d’avant le K.O. : debout, cœurs vides, étiquette Killer', () => {
    const { stage, cue } = open('out', 5, 5);
    scenes.shatter.play(stage, cue);
    const copy = stage.layer.querySelector('.tv-card')!;
    expect(copy.classList.contains('out')).toBe(false);
    expect(copy.querySelector<HTMLElement>('.tv-ko')!.hidden).toBe(true);
    expect(copy.querySelector<HTMLElement>('.tv-hearts')!.hidden).toBe(false);
    expect(copy.querySelectorAll('.tv-heart:not(.lost)')).toHaveLength(0);
    expect(copy.querySelector<HTMLElement>('.tv-card-sign')!.hidden).toBe(false);
    stage.stop();
  });
});
