import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeKiller } from '../../src/killer/engine';
import type { KillerLives, KillerSettings, KillerState } from '../../src/killer/types';
import type { Point } from '../../src/tv/effects';
import { killerBody } from '../../src/tv/killer';
import { createStage, type Cue, type KillerMoment, type SceneInfo } from '../../src/tv/killer-show';
import { missilePath } from '../../src/tv/killer-scenes/attacks';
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
 * Pose les cartes telles qu'au début de l'animation `scene` et ouvre sa scène,
 * sans la jouer. La cible est le dernier joueur, celui qui lance le premier ;
 * une erreur de la scène fait échouer le test.
 */
function open({ moment, ms }: SceneInfo, count: number, lives: KillerLives): Show {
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
  const stage = createStage(view, body, ms, (error) => {
    throw error;
  });
  return { stage, body, cue: { moment, player: 0, target, lost: moment === 'killer' ? 0 : 3, lives } };
}

const CASES = [2, 3, 4, 5, 6].flatMap((count) => [3, 5].map((lives) => [count, lives as KillerLives] as const));

describe.each(Object.entries(scenes))('%s', (_, scene: SceneInfo) => {
  it.each(CASES)('%i joueurs, %i vies : jouée sans erreur, cartes rendues à tout instant', (count, lives) => {
    for (const elapsed of [0, scene.ms / 2, scene.ms]) {
      const { stage, body, cue } = open(scene, count, lives);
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
    const { stage, cue } = open(scene, 2, 5);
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

describe('registre', () => {
  const namesOf = (moment: KillerMoment): string[] =>
    Object.keys(scenes).filter((name) => scenes[name].moment === moment);

  it('toutes les attaques, touches sur soi et éliminations', () => {
    expect(namesOf('attack')).toEqual(['dart', 'blade', 'lockOn', 'lightning', 'laser', 'shuriken', 'missile']);
    expect(namesOf('self')).toEqual(['dizzy', 'shortCircuit', 'haraKiri', 'scuttle']);
    expect(namesOf('out')).toEqual(['shatter', 'katana']);
  });
});

describe('durées et plein écran', () => {
  it.each<[string, KillerMoment, number, boolean]>([
    ['slotMachine', 'draw', 4000, true],
    ['stamp', 'killer', 1500, true],
    ['dart', 'attack', 1500, false],
    ['blade', 'attack', 1400, false],
    ['lockOn', 'attack', 1700, false],
    ['lightning', 'attack', 1400, false],
    ['laser', 'attack', 1500, false],
    ['shuriken', 'attack', 1500, false],
    ['missile', 'attack', 1900, false],
    ['dizzy', 'self', 1900, false],
    ['shortCircuit', 'self', 1700, false],
    ['haraKiri', 'self', 4450, true],
    ['scuttle', 'self', 4900, true],
    ['shatter', 'out', 4100, true],
    ['katana', 'out', 4000, true],
    ['versus', 'duel', 2500, true],
  ])('%s', (name, moment, ms, fullscreen) => {
    expect(scenes[name]).toMatchObject({ moment, ms, fullscreen });
  });
});

describe('tirage des numéros', () => {
  it.each([2, 3, 4, 5, 6])('%i joueurs : numéro caché jusqu’à l’arrêt de son rouleau, tous arrêtés à temps', (count) => {
    const { stage, cue } = open(scenes.slotMachine, count, 5);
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
    const { stage, cue } = open(scene, 6, 5);
    scene.play(stage, cue);
    vi.advanceTimersByTime(scene.ms - 1);
    expect(stage.cards[cue.target].querySelectorAll('.tv-heart.lost')).toHaveLength(3);
    expect(started.filter((a) => a.state === 'running')).toEqual([]);
    stage.stop();
  });
});

describe('missile', () => {
  /** Centres des cartes de 6 à 2 joueurs, dans l'ordre de jeu. */
  const LAYOUTS: Point[][] = [
    [[173, 189], [480, 189], [787, 189], [173, 411], [480, 411], [787, 411]],
    [[173, 189], [480, 189], [787, 189], [326, 411], [634, 411]],
    [[250, 189], [710, 189], [250, 411], [710, 411]],
    [[173, 300], [480, 300], [787, 300]],
    [[250, 300], [710, 300]],
  ];

  it('de n’importe quelle carte à une autre : pointe en avant, sans se retourner d’un coup, sur l’écran', () => {
    for (const centers of LAYOUTS) {
      for (const from of centers) {
        for (const to of centers) {
          if (from === to) continue;
          const path = missilePath(from, to);
          expect(path[0].at).toEqual(from);
          expect(path.at(-1)!.at).toEqual(to);
          for (let i = 1; i < path.length; i++) {
            const [previous, { at, angle }] = [path[i - 1], path[i]];
            expect(Math.abs(angle - previous.angle)).toBeLessThan(90);
            // Au milieu de chaque pas, la pointe suit à peu près le déplacement.
            const heading = ((angle + previous.angle) / 2) * (Math.PI / 180);
            const [dx, dy] = [at[0] - previous.at[0], at[1] - previous.at[1]];
            expect(Math.cos(heading) * dx + Math.sin(heading) * dy).toBeGreaterThan(0.7 * Math.hypot(dx, dy));
            expect(at[0]).toBeGreaterThan(0);
            expect(at[0]).toBeLessThan(960);
            expect(at[1]).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe('Court-circuit', () => {
  it('au plus 2 passages en négatif (photosensibilité), 9 secousses et autant de décharges', () => {
    const { stage, cue } = open(scenes.shortCircuit, 2, 5);
    const card = stage.cards[cue.player];
    scenes.shortCircuit.play(stage, cue);
    let flashes = 0;
    let negative = false;
    for (let t = 0; t < scenes.shortCircuit.ms; t += 10) {
      vi.advanceTimersByTime(10);
      const now = card.style.filter !== '';
      if (now && !negative) flashes++;
      negative = now;
    }
    expect(flashes).toBe(2);
    expect(negative).toBe(false);
    expect(started.filter(({ target }) => target === card)).toHaveLength(9);
    expect(started.filter(({ target, duration }) => target.querySelector('svg') && duration === 130)).toHaveLength(9);
    stage.stop();
  });

  it('arrêté pendant le négatif : carte rendue intacte', () => {
    const { stage, body, cue } = open(scenes.shortCircuit, 2, 5);
    const before = body.outerHTML;
    scenes.shortCircuit.play(stage, cue);
    vi.advanceTimersByTime(150);
    expect(stage.cards[cue.player].style.filter).toBe('invert(1)');
    stage.stop();
    expect(body.outerHTML).toBe(before);
    vi.advanceTimersByTime(scenes.shortCircuit.ms);
    expect(body.outerHTML).toBe(before);
  });
});

describe('touche sur soi en plein écran', () => {
  it.each([
    ['haraKiri', 1],
    ['haraKiri', 2],
    ['haraKiri', 3],
    ['scuttle', 1],
    ['scuttle', 2],
    ['scuttle', 3],
  ] as const)('%s, %i vies perdues : chaque cœur a le temps de tomber', (name, lost) => {
    const { stage, cue } = open(scenes[name], 6, 5);
    scenes[name].play(stage, { ...cue, lost });
    // Les moitiés de cœur sont les seules à être découpées.
    const halves = (): FakeAnimation[] =>
      started.filter(({ target }) => (target as HTMLElement).style.clipPath?.startsWith('polygon'));
    vi.advanceTimersByTime(scenes[name].ms - 1);
    expect(halves()).toHaveLength(2 * lost);
    for (const { duration } of halves()) expect(duration).toBeGreaterThanOrEqual(290);
    stage.stop();
  });

  it.each(['haraKiri', 'scuttle'])('%s : la copie de la carte est au format de 6 joueurs, cœurs intacts', (name) => {
    const { stage, cue } = open(scenes[name], 2, 5);
    scenes[name].play(stage, cue);
    const copy = stage.layer.querySelector('.tv-killer.count-6 > .tv-card')!;
    expect(copy.querySelector('.tv-name')!.textContent).toBe('Léa');
    expect(copy.querySelectorAll('.tv-heart.lost')).toHaveLength(0);
    stage.stop();
  });
});

describe('cœurs brisés près de la fin d’une scène', () => {
  it('resserrés, et tombés à temps', () => {
    const { stage } = open(scenes.dart, 6, 5);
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
    const { stage, cue } = open(scene, 5, 5);
    scene.play(stage, cue);
    vi.advanceTimersByTime(scene.ms - 700);
    const texts = [...stage.layer.children].map((el) => el.textContent);
    expect(texts).toContain('Bernadette-Loup');
    expect(texts).toContain('K.O.');
    stage.stop();
  });

  it.each(eliminations)('%s : la carte qui tombe est celle d’avant le K.O. : debout, cœurs vides, étiquette Killer', (_, scene) => {
    const { stage, cue } = open(scene, 5, 5);
    scene.play(stage, cue);
    const copy = stage.layer.querySelector('.tv-card')!;
    expect(copy.classList.contains('out')).toBe(false);
    expect(copy.querySelector<HTMLElement>('.tv-ko')!.hidden).toBe(true);
    expect(copy.querySelector<HTMLElement>('.tv-hearts')!.hidden).toBe(false);
    expect(copy.querySelectorAll('.tv-heart:not(.lost)')).toHaveLength(0);
    expect(copy.querySelector<HTMLElement>('.tv-card-sign')!.hidden).toBe(false);
    stage.stop();
  });
});
