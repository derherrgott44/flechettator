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
import { fakeCanvas, recordFills } from './fake-canvas';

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

  it('les duels', () => {
    expect(namesOf('duel')).toEqual(['versus', 'western', 'armWrestling', 'rams', 'fight', 'knights']);
  });

  it('21 animations en tout', () => {
    expect(Object.keys(scenes)).toHaveLength(21);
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
    ['western', 'duel', 4100, true],
    ['armWrestling', 'duel', 2900, true],
    ['rams', 'duel', 2700, true],
    ['fight', 'duel', 6850, true],
    ['knights', 'duel', 5500, true],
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

describe('duel', () => {
  const duels = Object.entries(scenes).filter(([, { moment }]) => moment === 'duel');
  /** Tous les couples de survivants d'une partie à 6, dans l'ordre de jeu, et un à 3. */
  const PAIRS = [
    ...NUMBERS.flatMap((_, a) => NUMBERS.map((_, b) => [6, a, b] as const).filter(([, , b]) => a < b)),
    [3, 0, 2] as const,
  ];

  it.each(duels)('%s : nom et numéro des deux survivants, quels qu’ils soient, et d’aucun autre', (duel, scene) => {
    // Seuls les textes comptent ici : 16 couples de ces deux duels, les plus longs à dessiner, dépasseraient 5 s.
    if (duel === 'fight' || duel === 'knights') fakeCanvas(false);
    for (const [count, player, target] of PAIRS) {
      const { stage, cue } = open(scene, count, 5);
      const seen = new Set<string>();
      scene.play(stage, { ...cue, player, target });
      for (let t = 0; t < scene.ms; t += 50) {
        // Textes du calque, un par élément qui en porte directement.
        for (const el of stage.layer.querySelectorAll('*')) {
          if (!el.childElementCount && el.textContent) el.textContent.split(' · ').forEach((text) => seen.add(text));
        }
        vi.advanceTimersByTime(50);
      }
      stage.stop();
      const rivals = [player, target];
      expect(NAMES.slice(0, count).filter((name) => seen.has(name))).toEqual(rivals.map((i) => NAMES[i]));
      const numbers = NUMBERS.slice(0, count).filter((number) => seen.has(String(number)));
      expect(numbers).toEqual(rivals.map((i) => NUMBERS[i]));
    }
  });

  it.each(duels)('%s : n’anime que des déplacements et des opacités (Fire Stick)', (_, scene) => {
    const { stage, cue } = open(scene, 6, 5);
    const animate = vi.spyOn(stage, 'animate');
    scene.play(stage, cue);
    vi.advanceTimersByTime(scene.ms - 1);
    const properties = new Set(animate.mock.calls.flatMap(([, frames]) => frames.flatMap(Object.keys)));
    for (const other of ['offset', 'easing']) properties.delete(other);
    expect([...properties].sort()).toEqual(['opacity', 'transform']);
    stage.stop();
  });

  /** Élément du calque qui contient le texte `name`, seul ou suivi du numéro. */
  const blockOf = (stage: SceneStage, name: string): HTMLElement =>
    [...stage.layer.children].reverse().find((el) => el.textContent!.includes(name)) as HTMLElement;
  /** Élément au texte exact `text`, dans `parent`. */
  const textIn = (parent: Element, text: string): HTMLElement =>
    [...parent.querySelectorAll<HTMLElement>('*')].find((el) => !el.childElementCount && el.textContent === text)!;
  /** Joueurs de la 3e et de la 4e carte : la première est à droite de la seconde. */
  const [PLAYER, TARGET] = [2, 3];
  const px = (value: string): number => parseFloat(value);

  it('Western : le premier à gauche, le second à droite, chacun à sa couleur, debout puis en gros plan', () => {
    const { stage, cue } = open(scenes.western, 6, 5);
    scenes.western.play(stage, { ...cue, player: PLAYER, target: TARGET });
    const [first, second] = [PLAYER, TARGET].map((i) => blockOf(stage, NAMES[i]));
    expect(px(first.style.left)).toBeLessThan(px(second.style.left));
    vi.advanceTimersByTime(2200);
    const [top, bottom] = [PLAYER, TARGET].map((i) => blockOf(stage, NAMES[i]));
    expect(top).not.toBe(first);
    expect(textIn(top, NAMES[PLAYER]).style.textAlign).toBe('left');
    expect(textIn(bottom, NAMES[TARGET]).style.textAlign).toBe('right');
    for (const [block, own, other] of [
      [first, PLAYER, TARGET],
      [top, PLAYER, TARGET],
      [second, TARGET, PLAYER],
      [bottom, TARGET, PLAYER],
    ] as const) {
      expect(block.innerHTML).toContain(stage.who(own).color);
      expect(block.innerHTML).not.toContain(stage.who(other).color);
    }
    stage.stop();
  });

  it('Béliers : le premier charge depuis la gauche, le second depuis la droite, même si leurs cartes sont à l’inverse', () => {
    const { stage, cue } = open(scenes.rams, 6, 5);
    const animate = vi.spyOn(stage, 'animate');
    scenes.rams.play(stage, { ...cue, player: PLAYER, target: TARGET });
    /** Écart au milieu de l'écran d'une copie, de son élan à son dernier choc. */
    const moves = (player: number): number[] => {
      const block = blockOf(stage, NAMES[player]);
      expect(block.querySelector<HTMLElement>('.tv-card')!.style.getPropertyValue('--color')).toBe(stage.who(player).color);
      const [, frames] = animate.mock.calls.find(([el]) => el === block)!;
      return frames.slice(1, -1).map(({ transform }) => px(String(transform).split('translate(')[1]) - 480);
    };
    const [first, second] = [moves(PLAYER), moves(TARGET)];
    expect(Math.max(...first)).toBeLessThan(0);
    // Exactement symétriques : aucun ne prend le dessus.
    expect(second).toEqual(first.map((x) => -x));
    stage.stop();
  });

  it('Béliers : les vraies cartes des deux rivaux, et elles seules, sont cachées, puis rendues à la fin', () => {
    const { stage, body, cue } = open(scenes.rams, 4, 5);
    const before = body.outerHTML;
    scenes.rams.play(stage, { ...cue, player: 1, target: 3 });
    for (const ms of [0, scenes.rams.ms - 1]) {
      vi.advanceTimersByTime(ms);
      expect(stage.cards.map((card) => card.style.visibility)).toEqual(['', 'hidden', '', 'hidden']);
      for (const player of [1, 3]) {
        expect(blockOf(stage, NAMES[player]).querySelector<HTMLElement>('.tv-card')!.style.visibility).toBe('');
      }
    }
    // Copies revenues à leur place, et immobiles : le relais ne se voit pas.
    expect(started.filter((a) => a.state === 'running')).toEqual([]);
    stage.stop();
    expect(body.outerHTML).toBe(before);
  });

  describe('Bras de fer', () => {
    /** Les deux moitiés, leurs textes, et le trajet de la poussée. */
    function push() {
      const { stage, cue } = open(scenes.armWrestling, 6, 5);
      const animate = vi.spyOn(stage, 'animate');
      scenes.armWrestling.play(stage, { ...cue, player: PLAYER, target: TARGET });
      vi.advanceTimersByTime(400);
      const halves = [PLAYER, TARGET].map((i) => blockOf(stage, NAMES[i]));
      const texts = halves.map((half, i) => textIn(half, NAMES[[PLAYER, TARGET][i]]).parentElement!);
      /** Déplacements de `el` pendant la poussée. */
      const path = (el: Element): number[] => {
        const [, frames] = animate.mock.calls.filter(([target]) => target === el).at(-1)!;
        return frames.map(({ transform }) => px(String(transform).split('translateX(')[1]));
      };
      return { stage, halves, texts, path };
    }

    it('le premier à gauche, le second à droite, chacun à sa couleur ; un texte ne bouge pas quand la limite bouge', () => {
      const { stage, halves, texts, path } = push();
      const [left, right] = halves.map((half, i) => px(half.style.left) + px(texts[i].style.left));
      expect(left).toBeLessThan(right);
      [PLAYER, TARGET].forEach((player, i) => {
        const probe = document.createElement('div');
        probe.style.background = stage.who(player).color;
        expect(halves[i].style.background).toBe(probe.style.background);
      });
      const moves = path(halves[1]);
      expect(path(texts[1])).toEqual(moves.map((x) => 0 - x));
      expect([moves[0], moves.at(-1)]).toEqual([0, 0]);
      expect(Math.min(...moves)).toBeLessThan(0);
      expect(Math.max(...moves)).toBeGreaterThan(0);
      stage.stop();
    });

    it('la limite, même poussée au plus loin, ne touche ni un nom ni un numéro', () => {
      const { stage, halves, texts, path } = push();
      const moves = path(halves[1]);
      /** Limite entre les couleurs à la hauteur `y`, sans poussée : de (507, 120) à (456, 408). */
      const edge = (y: number): number => 480 + (270 - y) * (150 / 840);
      const [left, right] = halves.map((half, i) => px(half.style.left) + px(texts[i].style.left));
      // Textes entre 120 et 408 px de haut.
      expect(left + px(texts[0].style.width)).toBeLessThan(edge(408) + Math.min(...moves));
      expect(right).toBeGreaterThan(edge(332) + Math.max(...moves));
      stage.stop();
    });
  });

  describe('Jeu de combat et Chevaliers', () => {
    /** Instant où les deux personnages sont en place, face à face (ms). */
    const FACING = { fight: 2300, knights: 900 };
    const brawls = ['fight', 'knights'] as const;

    it.each(brawls)('%s : personnages, le premier à gauche, le second à droite, chacun à sa couleur, pour tous les couples', (name) => {
      const fills = recordFills();
      for (const [count, player, target] of PAIRS) {
        const { stage, cue } = open(scenes[name], count, 5);
        scenes[name].play(stage, { ...cue, player, target });
        vi.advanceTimersByTime(FACING[name]);
        fills.length = 0;
        vi.advanceTimersByTime(50);
        // Seuls les personnages sont dessinés agrandis ; le second est retourné.
        const worn = (color: string) =>
          fills.filter((fill) => fill.color === color && Math.abs(fill.scale) > 1.1).map(({ x, scale }) => ({ x, scale }));
        const [first, second] = [player, target].map((i) => worn(stage.who(i).color));
        expect(first.length).toBeGreaterThan(3);
        expect(second.length).toBeGreaterThan(3);
        for (const { x, scale } of first) {
          expect(x).toBeLessThan(480);
          expect(scale).toBeGreaterThan(0);
        }
        for (const { x, scale } of second) {
          expect(x).toBeGreaterThan(480);
          expect(scale).toBeLessThan(0);
        }
        stage.stop();
      }
    });

    it.each(brawls)('%s : bandeaux, chacun de son côté, avec les vies qui lui restent sur celles du départ', (name) => {
      const { stage, cue } = open(scenes[name], 6, 3);
      stage.cards[TARGET].querySelectorAll('.tv-heart')[2].classList.add('lost');
      scenes[name].play(stage, { ...cue, player: PLAYER, target: TARGET });
      vi.advanceTimersByTime(FACING[name]);
      const bars = [PLAYER, TARGET].map((i) => blockOf(stage, NAMES[i]));
      expect(bars.map((bar) => px(bar.style.left) < 480)).toEqual([true, false]);
      bars.forEach((bar, i) => {
        const player = [PLAYER, TARGET][i];
        const badge = textIn(bar, String(NUMBERS[player]));
        const probe = document.createElement('div');
        probe.style.background = stage.who(player).color;
        expect(badge.style.background).toBe(probe.style.background);
        const cells = started.filter(({ target, keyframes }) => bar.contains(target) && keyframes[0].transform === 'scaleX(0)');
        expect(cells).toHaveLength(3);
        const empty = cells.filter(({ target }) => (target as HTMLElement).style.background.includes('rgb(90, 15, 24)'));
        expect(empty).toHaveLength(i);
      });
      stage.stop();
    });

    it('Jeu de combat : portraits, le premier à gauche, le second à droite, chacun à sa couleur', () => {
      const { stage, cue } = open(scenes.fight, 6, 5);
      scenes.fight.play(stage, { ...cue, player: PLAYER, target: TARGET });
      const [first, second] = [PLAYER, TARGET].map((i) => blockOf(stage, NAMES[i]));
      expect(px(first.style.left)).toBeLessThan(px(second.style.left));
      expect(textIn(first, NAMES[PLAYER]).style.textAlign).toBe('left');
      expect(textIn(second, NAMES[TARGET]).style.textAlign).toBe('right');
      // Le bandeau du front, à gauche seulement, est à la couleur du joueur.
      expect(first.innerHTML).toContain(`fill="${stage.who(PLAYER).color}"`);
      expect(second.innerHTML).not.toContain(stage.who(PLAYER).color);
      stage.stop();
    });

    it('Jeu de combat : « FIGHT ! » reste 0,9 s, et aucun coup n’est porté pendant ce temps', () => {
      const { stage, cue } = open(scenes.fight, 6, 5);
      const animate = vi.spyOn(stage, 'animate');
      scenes.fight.play(stage, cue);
      let shown = 0;
      let hits = 0;
      for (let t = 0; t < scenes.fight.ms; t += 10) {
        vi.advanceTimersByTime(10);
        const title = [...stage.layer.children].find((el) => el.textContent === 'FIGHT !');
        const over = started.filter(({ target, state }) => target === title && state === 'finished').length === 2;
        if (!title || over) continue;
        shown += 10;
        hits += animate.mock.calls.filter(([el]) => el.innerHTML.includes('#ff8a1f') && el !== title).length;
      }
      expect(shown).toBeGreaterThanOrEqual(900);
      expect(shown).toBeLessThanOrEqual(960);
      expect(hits).toBe(0);
      stage.stop();
    });

    it('Jeu de combat : les personnages ne bougent plus pendant « FIGHT ! », puis le combat reprend', () => {
      const fills = recordFills();
      const { stage, cue } = open(scenes.fight, 6, 5);
      scenes.fight.play(stage, { ...cue, player: PLAYER, target: TARGET });
      const colors = [PLAYER, TARGET].map((i) => stage.who(i).color);
      let now = 0;
      /** Place, à l'instant `ms`, de tout ce que les personnages portent à leur couleur. */
      const placesAt = (ms: number): number[] => {
        vi.advanceTimersByTime(ms - now - 50);
        fills.length = 0;
        vi.advanceTimersByTime(50);
        now = ms;
        const worn = fills.filter(({ color, scale }) => colors.includes(String(color)) && Math.abs(scale) > 1.1);
        return [...new Set(worn.map(({ x }) => Math.round(x)))];
      };
      // Pause de 2680 à 3180 ms : au temps du combat, ils se seraient déjà rejoints à la fin.
      const start = placesAt(2760);
      expect(start.length).toBeGreaterThan(3);
      expect(placesAt(3160)).toEqual(start);
      expect(placesAt(3500)).not.toEqual(start);
      stage.stop();
    });

    it.each(brawls)('%s : au plus 3 flashs blancs dans n’importe quelle seconde (photosensibilité)', (name) => {
      const { stage, cue } = open(scenes[name], 6, 5);
      const animate = vi.spyOn(stage, 'animate');
      scenes[name].play(stage, cue);
      const flashes: number[] = [];
      let seen = 0;
      for (let t = 0; t < scenes[name].ms; t += 10) {
        vi.advanceTimersByTime(10);
        for (const [el, frames] of animate.mock.calls.slice(seen)) {
          const { background, width } = (el as HTMLElement).style;
          if (background === 'rgb(255, 255, 255)' && width === '1440px' && frames.at(-1)!.opacity === 0) flashes.push(t);
        }
        seen = animate.mock.calls.length;
      }
      expect(flashes.length).toBeGreaterThan(3);
      for (const start of flashes) {
        expect(flashes.filter((t) => t >= start && t < start + 1000).length).toBeLessThanOrEqual(3);
      }
      stage.stop();
    });
  });
});
