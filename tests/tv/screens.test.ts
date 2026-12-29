import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers, type GameNumbers } from '../../src/cricket/numbers';
import type { Mark, Variant } from '../../src/cricket/types';
import type { KillerEntry, KillerSettings } from '../../src/killer/types';
import { SCHEMA_VERSION, type SavedGame } from '../../src/storage';
import { TV_PROTOCOL, type DrawMessage, type NumbersMessage, type StateMessage } from '../../src/tv/protocol';
import { createTvScreen, type TvScreen } from '../../src/tv/screens';
import { finishLabel, suggestFinishes } from '../../src/x01/finish';
import type { Dart, X01Entry, X01Settings } from '../../src/x01/types';
import { loadFirstScenes } from './first-scenes';
import { fakeAnimate, removeFakeAnimate, type FakeAnimation } from './fake-animate';
import { fakeCanvas } from './fake-canvas';

const NAMES = ['Léa', 'Tom', 'Maximilien', 'Zoé', 'Bernadette', 'Christophe'];
const COLORS = ['#ff5a68', '#4da3ff', '#ffb52e', '#3ecf8e', '#b98cff', '#f27fc8'];
/** Durée au bout de laquelle toute animation de victoire est finie (ms). */
const CELEBRATION_MS = 9000;

let root: HTMLElement;
let tv: TvScreen;

beforeEach(() => {
  // Hors période de Noël : le décor a ses propres tests (noel.test.ts).
  vi.useFakeTimers({ now: new Date(2026, 5, 1) });
  fakeCanvas();
  document.body.innerHTML = '<main></main>';
  root = document.querySelector('main')!;
  tv = createTvScreen(root);
  tv.setCode('482915');
  tv.setLink('connected');
});

afterEach(() => {
  removeFakeAnimate();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function message(game: SavedGame | null, live = false): StateMessage {
  return { t: 'state', v: TV_PROTOCOL, game, live };
}

function x01(log: X01Entry[], settings: Partial<X01Settings> = {}, players = ['Léa', 'Tom']): SavedGame {
  const all = { start: 501, doubleIn: false, doubleOut: true, ...settings };
  return { v: SCHEMA_VERSION, game: 'x01', players, settings: all, log };
}

function cricket(
  log: Mark[],
  { variant = 'standard', numbers = classicNumbers(), players = ['Léa', 'Tom'] }: {
    variant?: Variant;
    numbers?: GameNumbers;
    players?: string[];
  } = {},
): SavedGame {
  return { v: SCHEMA_VERSION, game: 'cricket', players, log, numbers, variant };
}

/** Numéros du Killer, dans l'ordre de `NAMES`. */
const NUMBERS = [8, 15, 3, 19, 11, 6];

function killer(log: KillerEntry[], settings: Partial<KillerSettings> = {}, players = NAMES.slice(0, 3)): SavedGame {
  const all: KillerSettings = { lives: 5, doublesOnly: false, ...settings };
  return { v: SCHEMA_VERSION, game: 'killer', players, numbers: NUMBERS.slice(0, players.length), settings: all, log };
}

function dart(segment: number, multiplier: Dart['multiplier'] = 1): Dart {
  return { kind: 'dart', segment, multiplier };
}

function volley(total: number, doubleFinish?: boolean): X01Entry {
  return doubleFinish === undefined ? { kind: 'volley', total } : { kind: 'volley', total, doubleFinish };
}

/** Marques de `player` : `count` sur chacune des cases. */
function marks(player: number, targets: number[], count = 3): Mark[] {
  return targets.flatMap((target) => Array.from({ length: count }, () => ({ player, target })));
}

function texts(selector: string): (string | null)[] {
  return [...root.querySelectorAll(selector)].map((el) => el.textContent);
}

function row(player: number): HTMLElement {
  return root.querySelector<HTMLElement>(`.tv-player[data-player="${player}"]`)!;
}

function info(player: number): string {
  return [...row(player).querySelectorAll('.tv-info > span')].map((el) => el.textContent).join(' | ');
}

function score(player: number): string | null {
  return row(player).querySelector('.tv-score')!.textContent;
}

/** Case d'un joueur dans la grille du Cricket. */
function cell(player: number, target: number): HTMLElement {
  return row(player).querySelector<HTMLElement>(`.tv-marks[data-target="${target}"]`)!;
}

function volleyMessage(): (string | null)[] | null {
  const el = root.querySelector('.tv-message');
  return el && ['name', 'points', 'remaining'].map((part) => el.querySelector(`.tv-message-${part}`)!.textContent);
}

/** Animation de victoire en cours, ou `null`. */
function celebration(): HTMLElement | null {
  return root.querySelector('.tv-celebration');
}

function banner(): string | null {
  const el = root.querySelector<HTMLElement>('.tv-banner');
  return el && !el.hidden ? el.textContent : null;
}

describe('jeu et variante', () => {
  it.each<[string, SavedGame, string, string[]]>([
    ['501, sortie double', x01([]), '501', ['Sortie double']],
    ['501, entrée et sortie doubles', x01([], { doubleIn: true }), '501', ['Entrée double', 'Sortie double']],
    ['301 sans option', x01([], { start: 301, doubleOut: false }), '301', []],
    ['Cricket Standard', cricket([]), 'Cricket', ['Standard']],
    ['Killer', killer([]), 'Killer', ['5 vies']],
    ['Killer, doubles seulement', killer([], { lives: 3, doublesOnly: true }), 'Killer', ['3 vies', 'Doubles seulement']],
    ['Cut Throat', cricket([], { variant: 'cutthroat' }), 'Cricket', ['Cut Throat', 'le plus bas gagne']],
  ])('%s', (_, game, title, tags) => {
    tv.show(message(game));
    expect(texts('.tv-game')).toEqual([title]);
    expect(texts('.tv-tag')).toEqual(tags);
  });
});

describe('joueurs', () => {
  it.each([1, 2, 3, 4, 5, 6])('%i joueur(s) : une ligne et une couleur chacun, dans l’ordre de jeu', (count) => {
    const players = NAMES.slice(0, count);
    for (const game of [x01([], {}, players), cricket([], { players })]) {
      tv.show(message(game));
      expect(texts('.tv-name')).toEqual(players);
      const rows = [...root.querySelectorAll<HTMLElement>('.tv-player')];
      expect(rows.map((r) => r.style.getPropertyValue('--color'))).toEqual(COLORS.slice(0, count));
      expect(rows[0].parentElement!.classList.contains(`count-${count}`)).toBe(true);
    }
  });

  it('un nom contenant du HTML est affiché tel quel, partout', () => {
    const players = ['<b>x</b>', 'Tom'];
    tv.show(message(x01([volley(100)], {}, players), true));
    expect(texts('.tv-name')[0]).toBe('<b>x</b>');
    expect(volleyMessage()![0]).toBe('<b>x</b>');
    tv.show(message(cricket([], { players })));
    expect(texts('.tv-name')[0]).toBe('<b>x</b>');
    tv.show(message(x01([volley(40, true)], { start: 40 }, players), true));
    expect(texts('.tv-winner')).toEqual(['<b>x</b>']);
    expect(root.querySelector('b b, .tv-name b, .tv-winner b')).toBeNull();
  });
});

describe('301 / 501', () => {
  it('grand score fléchettes déduites et fléchettes sous le nom', () => {
    tv.show(message(x01([dart(20, 3), dart(5)]), true));
    expect(score(0)).toBe('436');
    expect(info(0)).toBe('T20 · 5');
    expect(root.querySelector('[data-zone="T20"]')!.classList.contains('thrown')).toBe(true);
    expect(row(0).classList.contains('current')).toBe(true);
    expect(row(1).classList.contains('current')).toBe(false);
  });

  it('sans fléchette lancée : moyenne du joueur en cours, dernière volée et moyenne des autres', () => {
    tv.show(message(x01([volley(100), volley(60), volley(20)])));
    expect(info(0)).toBe('dern. volée 20 | moy. 60,0');
    expect(info(1)).toBe('moy. 60,0');
    expect(row(1).classList.contains('current')).toBe(true);
  });

  it('dernière volée en bust, ou aucune volée', () => {
    tv.show(message(x01([volley(60)], { start: 40 }, NAMES.slice(0, 3))));
    expect(info(0)).toBe('dern. volée Bust | moy. 0,0');
    expect(info(2)).toBe('moy. –');
  });

  it('entrée double : joueur pas encore ouvert, sans finish', () => {
    tv.show(message(x01([dart(20)], { start: 40, doubleIn: true })));
    expect(info(0)).toBe('20 | pas encore ouvert');
    expect(info(1)).toBe('pas encore ouvert');
    expect(score(0)).toBe('40');
    expect(root.querySelector('.tv-finish')).toBeNull();
  });

  it('141 puis T20 : finishes de 81 avec 2 fléchettes, le premier sur la cible', () => {
    tv.show(message(x01([dart(20, 3)], { start: 141 }), true));
    const routes = suggestFinishes(81, 2, true);
    expect(texts('.tv-finish')).toEqual(routes.map(finishLabel));
    const aimed = [...root.querySelectorAll<SVGElement>('.aim[data-zone]')];
    expect(aimed.map((z) => z.dataset.zone).sort()).toEqual(routes[0].map((d) => finishLabel([d])).sort());
  });

  it('sans finish possible : cible normale, aucun choix', () => {
    tv.show(message(x01([])));
    expect(root.querySelector('.tv-finish, .aim, .dimmed')).toBeNull();
    expect(root.querySelector('.tv-target')).not.toBeNull();
  });
});

describe('message de fin de volée', () => {
  it.each<[string, X01Entry[], number, (string | null)[]]>([
    ['100', [volley(100)], 501, ['Léa', '100', 'reste 401']],
    ['180', [volley(180)], 501, ['Léa', '180 !', 'reste 321']],
    ['bust', [volley(60)], 40, ['Léa', 'Bust !', 'reste 40']],
    ['3 fléchettes', [dart(20), dart(5), dart(1)], 501, ['Léa', '26', 'reste 475']],
    ['fin de volée', [dart(20), { kind: 'end' }], 501, ['Léa', '20', 'reste 481']],
  ])('%s : 2 secondes', (_, log, start, expected) => {
    tv.show(message(x01(log, { start }), true));
    expect(volleyMessage()).toEqual(expected);
    expect(root.querySelector<HTMLElement>('.tv-message')!.style.getPropertyValue('--color')).toBe(COLORS[0]);
    vi.advanceTimersByTime(1999);
    expect(volleyMessage()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(volleyMessage()).toBeNull();
  });

  it.each([1, 2, 3, 4, 5, 6])('%i joueur(s) : à la couleur de celui qui vient de lancer', (count) => {
    const players = NAMES.slice(0, count);
    const log: X01Entry[] = [];
    [100, 180, 0, 60, 45, 26].forEach((total, i) => {
      log.push(volley(total));
      tv.show(message(x01([...log], {}, players), true));
      expect(volleyMessage()![0]).toBe(players[i % count]);
      expect(root.querySelector<HTMLElement>('.tv-message')!.style.getPropertyValue('--color')).toBe(COLORS[i % count]);
    });
  });

  it('solo : la volée terminée est bien reconnue', () => {
    tv.show(message(x01([volley(60), volley(45)], {}, ['Léa']), true));
    expect(volleyMessage()).toEqual(['Léa', '45', 'reste 396']);
  });

  it('aucun message sans saisie en direct ni en cours de volée', () => {
    tv.show(message(x01([volley(100)])));
    expect(volleyMessage()).toBeNull();
    tv.show(message(x01([volley(100), dart(20)]), true));
    expect(volleyMessage()).toBeNull();
    tv.show(message(x01([]), true));
    expect(volleyMessage()).toBeNull();
  });

  it.each([
    ['correction ou reconnexion', message(x01([volley(100)]))],
    ['nouvelle saisie', message(x01([volley(100), dart(20)]), true)],
    ['retour à l’accueil', message(null)],
  ])('fermé aussitôt : %s', (_, next) => {
    tv.show(message(x01([volley(100)]), true));
    tv.show(next);
    expect(volleyMessage()).toBeNull();
  });

  it('le message suivant dure 2 secondes entières', () => {
    tv.show(message(x01([volley(100)]), true));
    vi.advanceTimersByTime(1500);
    tv.show(message(x01([volley(100), volley(60)]), true));
    vi.advanceTimersByTime(1500);
    expect(volleyMessage()).toEqual(['Tom', '60', 'reste 441']);
  });
});

describe('victoire', () => {
  const log = [volley(41), volley(60), volley(40, true)];
  const won = x01(log, { start: 81 });
  const wonCricket = cricket([...marks(1, [20], 4), ...marks(1, [19, 18, 17, 16, 15, 25])]);

  it('en direct : animation au nom du gagnant, puis scores finaux', () => {
    tv.show(message(won, true));
    expect(celebration()!.querySelector('.tv-celebration-text')!.textContent).toBe('Victoire !Léa');
    expect(volleyMessage()).toBeNull();
    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(celebration()).toBeNull();
    expect(texts('.tv-winner')).toEqual(['Léa']);
    expect(root.querySelector<HTMLElement>('.tv-victory')!.style.getPropertyValue('--color')).toBe(COLORS[0]);
    expect(texts('.tv-final-name')).toEqual(['Léa', 'Tom']);
    expect(texts('.tv-final-score')).toEqual(['0', '21']);
    expect(texts('.tv-highlight-text')).toEqual(['Tom · 60']);
    expect(texts('.tv-game')).toEqual(['81']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('Cricket : animation, puis points finaux', () => {
    tv.show(message(wonCricket, true));
    expect(celebration()!.querySelector('.tv-celebration-text')!.textContent).toBe('Victoire !Tom');
    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(celebration()).toBeNull();
    expect(texts('.tv-winner')).toEqual(['Tom']);
    expect(texts('.tv-final-score')).toEqual(['0', '20']);
    expect(root.querySelector('.tv-highlights')).toBeNull();
  });

  it.each([['301 / 501', won, 'Léa'], ['Cricket', wonCricket, 'Tom']])(
    'partie gagnée reprise (%s) : écran final direct',
    (_, game, winner) => {
      tv.show(message(game));
      expect(celebration()).toBeNull();
      expect(texts('.tv-winner')).toEqual([winner]);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it.each([0, 1, 2, 3, 4, 5])('écran final à la couleur du gagnant, joueur %i, dans les deux jeux', (winner) => {
    const x01Log = [...Array.from({ length: winner }, () => volley(1)), volley(40, true)];
    const cricketLog = [...marks(winner, [20], 4), ...marks(winner, [19, 18, 17, 16, 15, 25])];
    for (const game of [x01(x01Log, { start: 40 }, NAMES), cricket(cricketLog, { players: NAMES })]) {
      tv.show(message(game));
      expect(texts('.tv-winner')).toEqual([NAMES[winner]]);
      expect(root.querySelector<HTMLElement>('.tv-victory')!.style.getPropertyValue('--color')).toBe(COLORS[winner]);
      const cards = [...root.querySelectorAll<HTMLElement>('.tv-final')];
      expect(cards.map((c) => c.style.getPropertyValue('--color'))).toEqual(COLORS);
    }
  });

  it.each([1, 2, 3, 4, 5, 6])('écran final à %i joueur(s) : une carte chacun, dont le nombre fixe la taille', (count) => {
    tv.show(message(x01([volley(40, true)], { start: 40 }, NAMES.slice(0, count))));
    expect(texts('.tv-final-name')).toEqual(NAMES.slice(0, count));
    expect(root.querySelector('.tv-finals')!.className).toBe(`tv-finals count-${count}`);
  });

  it.each([
    ['canvas indisponible', () => fakeCanvas(false)],
    ['animations réduites', () => vi.stubGlobal('matchMedia', () => ({ matches: true }))],
  ])('%s : écran final direct', (_, prepare) => {
    prepare();
    tv.show(message(won, true));
    expect(celebration()).toBeNull();
    expect(texts('.tv-winner')).toEqual(['Léa']);
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ['« Corriger »', x01(log.slice(0, -1), { start: 81 })],
    ['« Rejouer »', x01([], { start: 81 })],
    ['accueil', null],
  ])('%s pendant l’animation : arrêt immédiat', (_, next) => {
    tv.show(message(won, true));
    vi.advanceTimersByTime(3000);
    tv.show(message(next));
    expect(celebration()).toBeNull();
    expect(root.querySelector('.tv-victory')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['outdated', 'waiting'] as const)('liaison « %s » pendant l’animation : arrêt, plus aucune image', (link) => {
    tv.show(message(won, true));
    vi.advanceTimersByTime(3000);
    tv.setLink(link);
    const frames = vi.spyOn(window, 'requestAnimationFrame');
    expect(celebration()).toBeNull();
    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(frames).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('liaison coupée puis rétablie : bandeau, sans arrêter ni relancer l’animation', () => {
    tv.show(message(won, true));
    vi.advanceTimersByTime(3000);
    const running = celebration();
    tv.setLink('lost');
    expect(banner()).toBe('Téléphone déconnecté');
    expect(root.querySelector('.tv-celebration .tv-banner, .tv-victory .tv-banner')).toBeNull();
    tv.setLink('connected');
    // Le téléphone renvoie son état à chaque reconnexion.
    tv.show(message(structuredClone(won)));
    expect(banner()).toBeNull();
    expect(celebration()).toBe(running);
    vi.advanceTimersByTime(5200);
    expect(celebration()).toBeNull();
    tv.setLink('lost');
    tv.setLink('connected');
    tv.show(message(won));
    expect(celebration()).toBeNull();
    expect(texts('.tv-winner')).toEqual(['Léa']);
  });

  it('« Corriger » puis nouvelle victoire : nouvelle animation', () => {
    tv.show(message(won, true));
    const first = celebration();
    tv.show(message(x01(log.slice(0, -1), { start: 81 })));
    tv.show(message(won, true));
    expect(celebration()).not.toBeNull();
    expect(celebration()).not.toBe(first);
  });
});

describe('tirage au sort', () => {
  const draw = (phase: DrawMessage['phase']): DrawMessage => ({
    t: 'draw',
    players: ['Léa', 'Tom', 'Zoé'],
    order: [2, 0, 1],
    phase,
  });
  const drawn = ['Zoé', 'Léa', 'Tom'];
  const won = x01([volley(40, true)], { start: 40 });

  /** Titre du tirage affiché, ou `undefined`. */
  const title = (): string | null | undefined => texts('.tv-draw h1')[0];

  function expectOrder(): void {
    expect(title()).toBe('Ordre de jeu');
    expect(texts('.tv-draw-name')).toEqual(drawn);
  }

  it('depuis l’attente : mélange, ordre aux couleurs de la partie, puis partie', async () => {
    tv.show(message(null));
    tv.draw(draw('shuffle'));
    expect(title()).toBe('Tirage au sort…');
    expect(root.querySelector('.tv-notice')).toBeNull();
    await vi.advanceTimersByTimeAsync(2600);
    tv.draw(draw('reveal'));
    expectOrder();
    const colors = [...root.querySelectorAll<HTMLElement>('.tv-draw-row')].map((r) => r.style.getPropertyValue('--color'));
    expect(colors).toEqual(COLORS.slice(0, 3));
    tv.show(message(x01([], {}, drawn)));
    expect(title()).toBeUndefined();
    expect(texts('.tv-name')).toEqual(drawn);
  });

  it('annonce reçue avant la fin du mélange, ou seule : ordre affiché', async () => {
    tv.draw(draw('shuffle'));
    await vi.advanceTimersByTimeAsync(500);
    tv.draw(draw('reveal'));
    expectOrder();
    expect(vi.getTimerCount()).toBe(0);
    tv.show(message(null));
    tv.draw(draw('reveal'));
    expectOrder();
  });

  it('aucune suite reçue : l’ordre reste affiché', async () => {
    tv.draw(draw('reveal'));
    await vi.advanceTimersByTimeAsync(60_000);
    expectOrder();
  });

  it.each([
    ['accueil', null],
    ['partie lancée', x01([], {}, drawn)],
    ['partie gagnée', won],
  ])('état reçu en plein mélange (%s) : tirage retiré, minuteries comprises', async (_, game) => {
    tv.draw(draw('shuffle'));
    await vi.advanceTimersByTimeAsync(700);
    tv.show(message(game));
    expect(title()).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('pendant l’animation de victoire : elle s’arrête, plus aucune image', () => {
    tv.show(message(won, true));
    vi.advanceTimersByTime(3000);
    tv.draw(draw('reveal'));
    expect(celebration()).toBeNull();
    expect(root.querySelector('.tv-victory')).toBeNull();
    expectOrder();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('pendant un message de fin de volée : il disparaît', () => {
    tv.show(message(x01([volley(100)]), true));
    tv.draw(draw('reveal'));
    expect(volleyMessage()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('victoire, « Rejouer », coupure puis retour pendant le tirage : l’état reçu prend la place', () => {
    tv.show(message(won, true));
    vi.advanceTimersByTime(3000);
    tv.draw(draw('shuffle'));
    tv.setLink('lost');
    expect(title()).toBe('Tirage au sort…');
    expect(banner()).toBe('Téléphone déconnecté');
    tv.setLink('connected');
    expect(banner()).toBeNull();
    expect(title()).toBe('Tirage au sort…');
    // Le téléphone tire encore : son état est la partie gagnée.
    tv.show(message(structuredClone(won)));
    expect(title()).toBeUndefined();
    expect(celebration()).toBeNull();
    expect(texts('.tv-winner')).toEqual(['Léa']);
    tv.draw(draw('reveal'));
    expectOrder();
    tv.show(message(x01([], {}, drawn)));
    expect(texts('.tv-name')).toEqual(drawn);
  });

  it('coupure depuis l’attente : bandeau, sans retour au code', () => {
    tv.draw(draw('shuffle'));
    tv.setLink('offline');
    expect(banner()).toBe('Pas de connexion internet');
    tv.setCode('111222');
    expect(title()).toBe('Tirage au sort…');
    tv.draw(draw('reveal'));
    expectOrder();
  });

  it.each(['waiting', 'outdated'] as const)('liaison « %s » : tirage oublié', (link) => {
    tv.draw(draw('shuffle'));
    tv.setLink(link);
    expect(title()).toBeUndefined();
    expect(vi.getTimerCount()).toBe(0);
    tv.setLink('connected');
    expect(root.textContent).toContain('Lancez une partie');
  });
});

describe('Cricket', () => {
  it('marques, points et numéros fermés par tous estompés', () => {
    const log = [...marks(0, [20], 4), ...marks(1, [19], 2), ...marks(1, [25], 1), ...marks(0, [18]), ...marks(1, [18])];
    tv.show(message(cricket(log), true));
    expect([20, 19, 18, 25].map((t) => cell(0, t).dataset.marks)).toEqual(['3', '0', '3', '0']);
    expect([20, 19, 18, 25].map((t) => cell(1, t).dataset.marks)).toEqual(['0', '2', '3', '1']);
    expect([score(0), score(1)]).toEqual(['20', '0']);
    const dead = [...root.querySelectorAll<HTMLElement>('.dead')].map((el) => el.dataset.target);
    expect(dead).toEqual(['18', '18', '18']);
  });

  it.each([1, 2, 3, 4, 5, 6])('grille à %i joueur(s) : une case par numéro et par joueur, colonne fermée par tous assombrie', (count) => {
    const players = NAMES.slice(0, count);
    tv.show(message(cricket(players.flatMap((_, player) => marks(player, [19])), { players })));
    const columns = [...root.querySelectorAll<HTMLElement>('.tv-number')].map((el) => el.dataset.target);
    expect(columns).toHaveLength(7);
    players.forEach((_, player) => {
      const cells = [...row(player).querySelectorAll<HTMLElement>('.tv-marks')];
      expect(cells.map((el) => el.dataset.target)).toEqual(columns);
      expect(cells.filter((el) => el.classList.contains('dead')).map((el) => el.dataset.target)).toEqual(['19']);
      // Mêmes cases que l'en-tête : le nom, les numéros, les points.
      expect(row(player).childElementCount).toBe(root.querySelector('.tv-numbers')!.childElementCount);
    });
    expect(root.querySelectorAll('.tv-number.dead')).toHaveLength(1);
  });

  it('numéros de la partie, y compris au choix', () => {
    tv.show(message(cricket([])));
    expect(texts('.tv-number')).toEqual(['20', '19', '18', '17', '16', '15', 'B']);
    const targets = [20, 14, 12, 9, 7, 3, 1];
    tv.show(message(cricket([], { numbers: { mode: 'custom', includeBull: false, targets } })));
    expect(texts('.tv-number')).toEqual(targets.map(String));
  });

  it('aucun joueur mis en avant, aucun message', () => {
    tv.show(message(cricket(marks(0, [20], 1)), true));
    expect(root.querySelector('.current')).toBeNull();
    expect(volleyMessage()).toBeNull();
  });
});

describe('Killer', () => {
  const END: KillerEntry = { kind: 'end' };
  /** Léa devient Killer, élimine Tom (5 vies), puis la main passe à Maximilien. */
  const out = [dart(8), dart(15, 3), dart(15, 2)];
  /** Tour suivant : Maximilien passe, Léa l'élimine et gagne. */
  const won = [...out, END, dart(3, 3), dart(3, 2)];

  function card(player: number): HTMLElement {
    return root.querySelector<HTMLElement>(`.tv-card[data-player="${player}"]`)!;
  }
  /** Vies affichées du joueur, ou `null` si ses cœurs sont cachés. */
  function hearts(player: number): number | null {
    const el = card(player).querySelector<HTMLElement>('.tv-hearts')!;
    return el.hidden ? null : el.querySelectorAll('.tv-heart:not(.lost)').length;
  }
  const isKo = (player: number): boolean => !card(player).querySelector<HTMLElement>('.tv-ko')!.hidden;
  const currentCards = (): Element[] => [...root.querySelectorAll('.tv-card.current')];

  it.each([2, 3, 4, 5, 6])('%i joueurs : une carte chacun, dans l’ordre de jeu', (count) => {
    const players = NAMES.slice(0, count);
    tv.show(message(killer([], {}, players)));
    expect(texts('.tv-card .tv-name')).toEqual(players);
    expect(texts('.tv-card-number')).toEqual(NUMBERS.slice(0, count).map(String));
    expect(root.querySelector(`.tv-killer.count-${count}`)).not.toBeNull();
    expect(currentCards()).toEqual([card(0)]);
  });

  it.each([true, false])('animations absentes ou pas encore chargées : nouvel état affiché aussitôt (live : %s)', (live) => {
    // Possibles seulement après la liaison : l'écran ne les a donc pas demandées.
    fakeAnimate();
    for (let count = 0; count <= out.length; count++) {
      const game = killer(out.slice(0, count));
      tv.show(message(game, live));
      expect(root.querySelector('.tv-effects, .tv-message, .tv-celebration')).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    }
    expect([0, 1, 2].map(hearts)).toEqual([5, null, 5]);
    expect(isKo(1)).toBe(true);
    expect(currentCards()).toEqual([card(2)]);
  });

  it('« Corriger » une élimination : cœurs rendus, plus de K.O. ; « Rétablir » la remet', () => {
    tv.show(message(killer(out), true));
    tv.show(message(killer(out.slice(0, -1))));
    expect(isKo(1)).toBe(false);
    expect(card(1).classList.contains('out')).toBe(false);
    expect(hearts(1)).toBe(2);
    expect(currentCards()).toEqual([card(0)]);
    tv.show(message(killer(out), true));
    expect(isKo(1)).toBe(true);
  });

  it('victoire : animation commune, puis classement aux couleurs des joueurs', () => {
    tv.show(message(killer(won.slice(0, -1)), true));
    tv.show(message(killer(won), true));
    // Maximilien a passé son tour : Léa est de nouveau active et gagne.
    expect(celebration()!.querySelector('.tv-celebration-text')!.textContent).toBe('Victoire !Léa');
    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(celebration()).toBeNull();
    expect(texts('.tv-winner')).toEqual(['Léa']);
    expect(texts('.tv-final-title')).toEqual(['Classement']);
    expect(texts('.tv-final-name')).toEqual(['Léa', 'Maximilien', 'Tom']);
    expect(texts('.tv-final-score')).toEqual(['1er', '2e', '3e']);
    const colors = [...root.querySelectorAll<HTMLElement>('.tv-final')].map((el) => el.style.getPropertyValue('--color'));
    expect(colors).toEqual([COLORS[0], COLORS[2], COLORS[1]]);
  });

  it('« Corriger » la dernière élimination : la partie reprend, le K.O. disparaît', () => {
    tv.show(message(killer(won), true));
    tv.show(message(killer(won.slice(0, -1))));
    expect(celebration()).toBeNull();
    expect(root.querySelector('.tv-victory')).toBeNull();
    expect([isKo(1), isKo(2)]).toEqual([true, false]);
    expect(hearts(2)).toBe(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('partie d’un autre jeu ensuite : affichée normalement', () => {
    tv.show(message(killer(out)));
    tv.show(message(x01([])));
    expect(root.querySelector('.tv-card')).toBeNull();
    expect(root.querySelectorAll('.tv-player')).toHaveLength(2);
  });

  describe('animations', () => {
    /** Durée au bout de laquelle toute suite d'animations est finie (ms). */
    const SHOW_MS = 20_000;
    let started: FakeAnimation[];

    beforeEach(async () => {
      started = fakeAnimate();
      // L'écran demande les animations dès que le téléphone est relié.
      tv.setLink('lost');
      tv.setLink('connected');
      await loadFirstScenes();
    });

    const effects = (): Element | null => root.querySelector('.tv-effects');
    const cardsHtml = (): string => root.querySelector('.tv-killer')!.outerHTML;

    /** Écran de `game`, reçu directement par une autre télé. */
    function direct(game: SavedGame): string {
      const other = document.createElement('main');
      document.body.append(other);
      const fresh = createTvScreen(other);
      fresh.setLink('connected');
      fresh.show(message(game));
      const html = other.querySelector('.tv-killer')!.outerHTML;
      other.remove();
      return html;
    }

    /** Rien ne tourne plus et l'écran est celui de `game` reçu sans animation. */
    function expectAtRest(game: SavedGame): void {
      expect(effects()).toBeNull();
      expect(cardsHtml()).toBe(direct(game));
      expect(started.filter((a) => a.state === 'running')).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
    }

    /** Montre la partie sans sa dernière saisie, puis cette saisie en direct. */
    function play(log: KillerEntry[], players?: string[]): SavedGame {
      // Par l'accueil : une partie déjà vue avant une correction passerait pour un « Rétablir ».
      tv.show(message(null));
      tv.show(message(killer(log.slice(0, -1), {}, players)));
      const game = killer(log, {}, players);
      tv.show(message(game, true));
      return game;
    }

    /** Saisies à animer, avec les joueurs. */
    const cases: [string, KillerEntry[], number][] = [
      ['devient Killer', [dart(8)], 3],
      ['attaque', [dart(8), dart(15, 2)], 3],
      ['troisième fléchette, la main passe', [dart(8), dart(15), dart(3)], 3],
      ['sur soi', [dart(8), dart(8, 3)], 3],
      ['élimination à 4', out, 4],
      ['élimination à 3, puis duel', out, 3],
      ['s’élimine, puis duel', [dart(8), dart(8, 3), dart(8, 3)], 3],
    ];

    it.each(cases)('%s : jouée, puis l’écran exact', (_, log, count) => {
      const game = play(log, NAMES.slice(0, count));
      expect(effects()).not.toBeNull();
      vi.advanceTimersByTime(SHOW_MS);
      expectAtRest(game);
    });

    it.each(cases)('%s : « Corriger » à tout instant laisse l’écran exact', (_, log, count) => {
      const players = NAMES.slice(0, count);
      for (const elapsed of [0, 200, 700, 1400, 1600, 2500, 4500, 6000]) {
        play(log, players);
        vi.advanceTimersByTime(elapsed);
        const undone = killer(log.slice(0, -1), {}, players);
        tv.show(message(undone));
        expectAtRest(undone);
        vi.advanceTimersByTime(SHOW_MS);
        expectAtRest(undone);
      }
    });

    it('attaque : la carte de celui qui lance reste active et les cœurs d’avant se brisent un à un', () => {
      play([dart(8), dart(3), dart(15, 3)]);
      expect(currentCards()).toEqual([card(0)]);
      expect(hearts(1)).toBe(5);
      const seen = new Set<number | null>();
      for (let t = 0; t < 1400; t += 20) {
        vi.advanceTimersByTime(20);
        seen.add(hearts(1));
        expect(currentCards()).toEqual([card(0)]);
      }
      expect([...seen]).toEqual([5, 4, 3, 2]);
      vi.advanceTimersByTime(SHOW_MS);
      expect(currentCards()).toEqual([card(1)]);
      expect(hearts(1)).toBe(2);
    });

    it('élimination : l’état reçu est posé avant elle, puis « K.O. » et le duel', () => {
      play(out);
      vi.advanceTimersByTime(1499);
      expect(isKo(1)).toBe(false);
      vi.advanceTimersByTime(1);
      expect(isKo(1)).toBe(true);
      expect(currentCards()).toEqual([card(2)]);
      vi.advanceTimersByTime(4100);
      // Les deux survivants, dans l'ordre de jeu.
      expect(effects()!.textContent).toContain('Léa');
      expect(effects()!.textContent).toContain('Maximilien');
      expect(effects()!.textContent).not.toContain('Tom');
    });

    it('élimination gagnante : pas de duel, puis la victoire est animée', () => {
      play(won);
      vi.advanceTimersByTime(1500 + 4100 - 1);
      expect(celebration()).toBeNull();
      expect(effects()).not.toBeNull();
      vi.advanceTimersByTime(1);
      expect(effects()).toBeNull();
      expect(celebration()).not.toBeNull();
      vi.advanceTimersByTime(CELEBRATION_MS);
      expect(texts('.tv-winner')).toEqual(['Léa']);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('élimination gagnante, coupure pendant l’animation : victoire animée quand même', () => {
      const game = play(won);
      vi.advanceTimersByTime(100);
      tv.setLink('lost');
      vi.advanceTimersByTime(1500 + 4100);
      expect(celebration()).not.toBeNull();
      tv.setLink('connected');
      tv.show(message(structuredClone(game)));
      expect(celebration()).not.toBeNull();
    });

    it('nouvelle touche : l’animation s’arrête, l’état d’avant est posé, la sienne se joue', () => {
      play([dart(8), dart(15, 2)]);
      vi.advanceTimersByTime(500);
      const first = effects();
      const next = killer([dart(8), dart(15, 2), dart(3)]);
      tv.show(message(next, true));
      expect(effects()).not.toBeNull();
      expect(effects()).not.toBe(first);
      expect(root.querySelectorAll('.tv-effects')).toHaveLength(1);
      expect([0, 1, 2].map(hearts)).toEqual([5, 3, 5]);
      expect(currentCards()).toEqual([card(0)]);
      vi.advanceTimersByTime(1400);
      expect(hearts(2)).toBe(4);
      vi.advanceTimersByTime(SHOW_MS);
      expectAtRest(next);
    });

    describe('« Joueur suivant » pendant l’animation', () => {
      it('seule la carte active change, aussitôt ; l’animation va au bout', () => {
        play([dart(8), dart(15, 2)]);
        vi.advanceTimersByTime(500);
        const running = effects();
        expect(hearts(1)).toBe(4);
        const next = killer([dart(8), dart(15, 2), END]);
        tv.show(message(next, true));
        expect(effects()).toBe(running);
        expect(currentCards()).toEqual([card(1)]);
        expect(hearts(1)).toBe(4);
        vi.advanceTimersByTime(200);
        expect(hearts(1)).toBe(3);
        expect(effects()).toBe(running);
        vi.advanceTimersByTime(SHOW_MS);
        expectAtRest(next);
      });

      it.each([100, 1600, 5700])('élimination puis duel, à %i ms : rien n’est coupé, la main ne revient jamais en arrière', (elapsed) => {
        const log = [dart(8), dart(15, 3), dart(15, 2)];
        const players = NAMES.slice(0, 3);
        // Avec un joueur qui passe encore la main ensuite.
        play(log, players);
        vi.advanceTimersByTime(elapsed);
        const once = killer([...log, END]);
        tv.show(message(once, true));
        const twice = killer([...log, END, END]);
        tv.show(message(twice, true));
        for (let t = elapsed; t < 1500 + 4100 + 2500 - 50; t += 50) {
          expect(effects()).not.toBeNull();
          expect(currentCards()).toEqual([card(2)]);
          vi.advanceTimersByTime(50);
        }
        vi.advanceTimersByTime(SHOW_MS);
        expectAtRest(twice);
      });

      it('une touche ensuite : elle arrête tout et joue la sienne', () => {
        play([dart(8), dart(15, 2)]);
        vi.advanceTimersByTime(300);
        tv.show(message(killer([dart(8), dart(15, 2), END]), true));
        const next = killer([dart(8), dart(15, 2), END, dart(15)]);
        tv.show(message(next, true));
        expect(root.querySelectorAll('.tv-effects')).toHaveLength(1);
        expect(hearts(1)).toBe(3);
        expect(currentCards()).toEqual([card(1)]);
        expect(effects()!.textContent).toContain('Killer');
        vi.advanceTimersByTime(SHOW_MS);
        expectAtRest(next);
      });

      it('même partie renvoyée après une coupure : rien n’est coupé', () => {
        play([dart(8), dart(15, 2)]);
        const next = killer([dart(8), dart(15, 2), END]);
        tv.show(message(next, true));
        const running = effects();
        tv.setLink('lost');
        tv.setLink('connected');
        tv.show(message(structuredClone(next)));
        expect(effects()).toBe(running);
        vi.advanceTimersByTime(SHOW_MS);
        expectAtRest(next);
      });

      it('reçu à la reconnexion, sans être en direct : l’animation va au bout, la carte active change', () => {
        play([dart(8), dart(15, 2)]);
        vi.advanceTimersByTime(300);
        const running = effects();
        tv.setLink('lost');
        tv.setLink('connected');
        const next = killer([dart(8), dart(15, 2), END]);
        tv.show(message(next));
        expect(effects()).toBe(running);
        expect(currentCards()).toEqual([card(1)]);
        vi.advanceTimersByTime(1100);
        expect(effects()).toBe(running);
        vi.advanceTimersByTime(SHOW_MS);
        expectAtRest(next);
      });

      it('sans animation en cours : état affiché directement', () => {
        const next = killer([dart(8), END]);
        tv.show(message(killer([dart(8)])));
        tv.show(message(next, true));
        expectAtRest(next);
      });
    });

    it('coupure puis retour avec la même partie : ni coupée ni rejouée', () => {
      const game = play(out);
      vi.advanceTimersByTime(700);
      const running = effects();
      const count = started.length;
      tv.setLink('lost');
      expect(banner()).toBe('Téléphone déconnecté');
      tv.setLink('connected');
      tv.show(message(structuredClone(game)));
      expect(banner()).toBeNull();
      expect(effects()).toBe(running);
      expect(started).toHaveLength(count);
      vi.advanceTimersByTime(SHOW_MS);
      expectAtRest(game);
      tv.show(message(structuredClone(game)));
      expectAtRest(game);
    });

    it('reprise, reconnexion et « Rétablir » : état affiché directement', () => {
      const game = killer(out);
      tv.show(message(game));
      expectAtRest(game);
      tv.show(message(killer(out.slice(0, -1))));
      tv.show(message(game, true));
      expectAtRest(game);
    });

    it('fléchette sans effet dans le journal : rien à animer', () => {
      const game = play([dart(8), dart(15), dart(20)]);
      expectAtRest(game);
    });

    it('animations réduites : aucune, tirage des numéros compris', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      const game = play(out);
      expectAtRest(game);
      tv.numbers({ t: 'numbers', players: NAMES.slice(0, 3), numbers: NUMBERS.slice(0, 3), settings: { lives: 5, doublesOnly: false } });
      expect(effects()).toBeNull();
      expect(started).toEqual([]);
    });

    it('fichier d’animations absent : cœurs à jour aussitôt, partie suivante jouable', async () => {
      vi.resetModules();
      vi.doMock('../../src/tv/killer-scenes/index', () => {
        throw new Error('fichier absent');
      });
      const screens = await import('../../src/tv/screens');
      const show = await import('../../src/tv/killer-show');
      root.replaceChildren();
      tv = screens.createTvScreen(root);
      tv.setLink('connected');
      expect(await show.loadScenes()).toBeNull();
      play([dart(8), dart(15, 2)]);
      expect(effects()).toBeNull();
      expect(hearts(1)).toBe(3);
      play(won);
      expect(celebration()).not.toBeNull();
      play([dart(8)]);
      expect(currentCards()).toEqual([card(0)]);
      expect(effects()).toBeNull();
      vi.doUnmock('../../src/tv/killer-scenes/index');
      vi.resetModules();
    });

    it('chargement raté puis possible, liaison stable : une touche le redemande, une suivante est animée', async () => {
      vi.resetModules();
      vi.doMock('../../src/tv/killer-scenes/index', () => {
        throw new Error('fichier absent');
      });
      const screens = await import('../../src/tv/screens');
      const show = await import('../../src/tv/killer-show');
      root.replaceChildren();
      tv = screens.createTvScreen(root);
      tv.setLink('connected');
      expect(await show.loadScenes()).toBeNull();
      vi.doUnmock('../../src/tv/killer-scenes/index');
      const log = [dart(8), dart(15, 2), dart(3)];
      tv.show(message(killer(log.slice(0, 1))));
      tv.show(message(killer(log.slice(0, 2)), true));
      expect(effects()).toBeNull();
      expect(hearts(1)).toBe(3);
      // Laisse finir la demande de l'écran, sans en faire une autre ici.
      await vi.waitFor(() => {
        play(log);
        expect(effects()).not.toBeNull();
      });
      vi.resetModules();
    });

    describe('fichier disparu du serveur (404)', () => {
      let reload: ReturnType<typeof vi.fn<() => void>>;
      let show: typeof import('../../src/tv/killer-show');

      /** Page télé neuve, dont le fichier d'animations n'existe plus. */
      async function open(): Promise<void> {
        vi.resetModules();
        const screens = await import('../../src/tv/screens');
        show = await import('../../src/tv/killer-show');
        root.replaceChildren();
        tv = screens.createTvScreen(root, reload);
        tv.setLink('connected');
      }

      /** Attend la réponse à la demande en cours, ou en fait une. */
      const answered = async (): Promise<void> => {
        await show.loadScenes();
        await Promise.resolve();
      };

      beforeEach(() => {
        sessionStorage.clear();
        reload = vi.fn<() => void>();
        const missing = 'data:text/javascript,throw new Error("fichier absent")//';
        vi.doMock('virtual:killer-scenes-url', () => ({ default: missing }));
        vi.doMock('../../src/tv/killer-scenes/index', () => {
          throw new Error('fichier absent');
        });
        performance.getEntriesByName = () => [{ responseStatus: 404 }] as unknown as PerformanceEntryList;
      });

      afterEach(() => {
        delete (performance as Partial<Performance>).getEntriesByName;
        vi.doUnmock('virtual:killer-scenes-url');
        vi.doUnmock('../../src/tv/killer-scenes/index');
        vi.resetModules();
        sessionStorage.clear();
      });

      it('écran libre : la page se recharge, une seule fois', async () => {
        await open();
        tv.show(message(null));
        await answered();
        expect(reload).toHaveBeenCalledTimes(1);
        await open(); // page rechargée
        tv.show(message(null));
        await answered();
        tv.show(message(null));
        await answered();
        expect(reload).toHaveBeenCalledTimes(1);
      });

      it('partie ou tirage affiché, même liaison perdue : seulement une fois l’écran libre', async () => {
        await open();
        tv.show(message(killer([dart(8)])));
        await answered();
        play([dart(8), dart(15, 2)]);
        expect(hearts(1)).toBe(3);
        await answered();
        tv.setLink('lost');
        tv.setLink('connected');
        await answered();
        tv.numbers({ t: 'numbers', players: NAMES.slice(0, 3), numbers: NUMBERS.slice(0, 3), settings: { lives: 5, doublesOnly: false } });
        await answered();
        play(won);
        await answered();
        expect(reload).not.toHaveBeenCalled();
        tv.show(message(null));
        await answered();
        expect(reload).toHaveBeenCalledTimes(1);
      });

      it('réseau coupé quand l’écran se libère : pas de rechargement', async () => {
        await open();
        tv.show(message(killer([dart(8)])));
        await answered();
        performance.getEntriesByName = () => [{ responseStatus: 0 }] as unknown as PerformanceEntryList;
        tv.show(message(null));
        await answered();
        expect(reload).not.toHaveBeenCalled();
      });
    });

    it('animation en erreur : l’état s’affiche, la victoire aussi', () => {
      Element.prototype.animate = () => {
        throw new Error('animation refusée');
      };
      const game = play([dart(8), dart(15, 2)]);
      vi.advanceTimersByTime(0);
      expectAtRest(game);
      play(won);
      // Une erreur par animation : attaque, puis élimination.
      vi.advanceTimersByTime(10);
      expect(effects()).toBeNull();
      expect(texts('.tv-winner')).toEqual(['Léa']);
    });

    describe('tirage des numéros', () => {
      const numbers: NumbersMessage = {
        t: 'numbers',
        players: NAMES.slice(0, 3),
        numbers: NUMBERS.slice(0, 3),
        settings: { lives: 5, doublesOnly: false },
      };

      it.each([500, 4000, 6000])('partie reçue à %i ms : elle prend la place, sur les mêmes cartes', (elapsed) => {
        tv.numbers(numbers);
        const cards = root.querySelector('.tv-killer');
        expect([...root.querySelectorAll<HTMLElement>('.tv-card-number')].map((el) => el.style.opacity)).toEqual(['0', '0', '0']);
        vi.advanceTimersByTime(elapsed);
        const game = killer([]);
        tv.show(message(game));
        expectAtRest(game);
        expect(root.querySelector('.tv-killer')).toBe(cards);
      });

      it('Retour, ou autres numéros : l’animation s’arrête', () => {
        tv.numbers(numbers);
        vi.advanceTimersByTime(500);
        tv.show(message(null));
        expect(root.querySelector('.tv-effects, .tv-killer')).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
        tv.numbers(numbers);
        tv.numbers({ ...numbers, numbers: [1, 2, 4] });
        expect(root.querySelectorAll('.tv-effects')).toHaveLength(1);
        vi.advanceTimersByTime(SHOW_MS);
        expect(effects()).toBeNull();
        expect(texts('.tv-card-number')).toEqual(['1', '2', '4']);
        expect(cardsHtml()).not.toContain('opacity');
      });

      it('coupure pendant le tirage : il continue', () => {
        tv.numbers(numbers);
        const running = effects();
        tv.setLink('lost');
        tv.setLink('connected');
        expect(effects()).toBe(running);
      });
    });
  });

  describe('numéros tirés', () => {
    const numbers: NumbersMessage = {
      t: 'numbers',
      players: NAMES.slice(0, 3),
      numbers: NUMBERS.slice(0, 3),
      settings: { lives: 3, doublesOnly: true },
    };
    const showsNumbers = (): boolean => root.querySelector('.tv-killer') !== null && currentCards().length === 0;

    it('cartes à pleine vie, sans joueur actif, puis la partie', () => {
      tv.show(message(null));
      tv.numbers(numbers);
      expect(texts('.tv-tag')).toEqual(['3 vies', 'Doubles seulement']);
      expect(texts('.tv-card-number')).toEqual(['8', '15', '3']);
      expect([0, 1, 2].map(hearts)).toEqual([3, 3, 3]);
      expect(showsNumbers()).toBe(true);
      vi.advanceTimersByTime(60_000);
      expect(showsNumbers()).toBe(true);
      tv.show(message(killer([], numbers.settings)));
      expect(currentCards()).toEqual([card(0)]);
    });

    it('Retour pendant l’annonce : l’état sans partie quitte les numéros', () => {
      tv.numbers(numbers);
      tv.show(message(null));
      expect(root.querySelector('.tv-killer')).toBeNull();
      expect(root.textContent).toContain('Lancez une partie');
    });

    it('« Rejouer » : écran final, ordre, numéros, puis partie', () => {
      tv.show(message(killer(won), true));
      tv.draw({ t: 'draw', players: numbers.players, order: [2, 0, 1], phase: 'reveal' });
      expect(root.querySelector('.tv-victory')).toBeNull();
      expect(texts('.tv-draw h1')).toEqual(['Ordre de jeu']);
      tv.numbers(numbers);
      expect(root.querySelector('.tv-draw')).toBeNull();
      expect(showsNumbers()).toBe(true);
      tv.show(message(killer([], numbers.settings)));
      expect(currentCards()).toEqual([card(0)]);
    });

    it('pendant l’animation de victoire : elle s’arrête', () => {
      tv.show(message(killer(won), true));
      vi.advanceTimersByTime(3000);
      tv.numbers(numbers);
      expect(celebration()).toBeNull();
      expect(showsNumbers()).toBe(true);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('liaison perdue : seul le bandeau change', () => {
      tv.numbers(numbers);
      const before = root.querySelector('.tv-killer');
      tv.setLink('lost');
      expect(banner()).toBe('Téléphone déconnecté');
      expect(root.querySelector('.tv-killer')).toBe(before);
      tv.setLink('connected');
      expect(banner()).toBeNull();
      expect(root.querySelector('.tv-killer')).toBe(before);
    });

    it.each(['waiting', 'outdated'] as const)('liaison « %s » : numéros oubliés', (link) => {
      tv.numbers(numbers);
      tv.setLink(link);
      expect(root.querySelector('.tv-killer')).toBeNull();
      tv.setLink('connected');
      expect(root.textContent).toContain('Lancez une partie');
    });
  });
});

describe('animation de chaque saisie', () => {
  /** Durée au bout de laquelle tout effet est fini, message de volée non compris (ms). */
  const EFFECT_MS = 2000;
  const FLIGHT_MS = 330;
  const HOLD_MS = 500;

  let started: FakeAnimation[];

  beforeEach(() => {
    started = fakeAnimate();
  });

  /** Partie sans sa dernière saisie. */
  function before(game: SavedGame): SavedGame {
    return { ...game, log: game.log.slice(0, -1) } as SavedGame;
  }

  /** Montre la partie sans sa dernière saisie, puis cette saisie en direct. */
  function play(game: SavedGame): void {
    tv.show(message(before(game)));
    tv.show(message(game, true));
  }

  /** L'écran est exactement celui que `game` donne sans aucune animation. */
  function expectScreen(game: SavedGame | null): void {
    const other = document.createElement('main');
    // Dans le document : les tailles de police en dépendent.
    document.body.append(other);
    const screen = createTvScreen(other);
    screen.setCode('482915');
    screen.setLink('connected');
    screen.show(message(game));
    other.remove();
    // `isEqualNode` : l'ordre des attributs est sans importance. Le texte n'est comparé que pour montrer l'écart.
    if (!root.isEqualNode(other)) expect(root.innerHTML).toBe(other.innerHTML);
    expect(root.isEqualNode(other)).toBe(true);
  }

  function flyingDart(): Element | null {
    return root.querySelector('.tv-dart');
  }

  function zone(name: string): Element {
    return root.querySelector(`[data-zone="${name}"]`)!;
  }

  function expectAtRest(game: SavedGame | null): void {
    expectScreen(game);
    expect(started.filter((a) => a.state === 'running')).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  }

  describe('301 / 501', () => {
    it('la zone et le score changent à l’impact, puis l’écran est celui sans animation', () => {
      const game = x01([volley(100), volley(60), dart(20, 3)], { start: 301 });
      play(game);
      expect(flyingDart()).not.toBeNull();
      expect(root.querySelector('.tv-effects')!.getAttribute('aria-hidden')).toBe('true');
      expect(score(0)).toBe('201');
      expect(zone('T20').classList.contains('thrown')).toBe(false);
      vi.advanceTimersByTime(FLIGHT_MS);
      expect(zone('T20').classList.contains('thrown')).toBe(true);
      expect(info(0)).toBe('T20');
      expect(score(0)).toBe('201');
      vi.advanceTimersByTime(190);
      const value = Number(score(0));
      expect(value).toBeLessThan(201);
      expect(value).toBeGreaterThan(141);
      vi.advanceTimersByTime(EFFECT_MS);
      expect(volleyMessage()).toBeNull();
      expectAtRest(game);
    });

    it('un score qui perd un chiffre ne dépasse jamais sa place', () => {
      play(x01([dart(20)], { start: 110 }));
      vi.advanceTimersByTime(FLIGHT_MS);
      expect(score(0)).toBe('99');
    });

    it('finish proposé : zones jaunes du nouvel état à l’impact seulement', () => {
      const game = x01([dart(20, 3)], { start: 141 });
      play(game);
      const aimed = (): (string | undefined)[] => [...root.querySelectorAll<SVGElement>('.aim')].map((z) => z.dataset.zone);
      expect(aimed()).toContain('T20');
      vi.advanceTimersByTime(FLIGHT_MS);
      expect(aimed().sort()).toEqual(['D12', 'T19']);
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    it('zone touchée deux fois : plus claire à l’impact', () => {
      play(x01([dart(20, 3), dart(20, 3)]));
      expect(zone('T20').getAttribute('class')).toBe('thrown');
      vi.advanceTimersByTime(FLIGHT_MS);
      expect(zone('T20').getAttribute('class')).toBe('thrown-twice');
    });

    it('zone touchée trois fois : troisième teinte à l’impact, jusqu’au message', () => {
      play(x01([dart(20, 3), dart(20, 3), dart(20, 3)]));
      expect(zone('T20').getAttribute('class')).toBe('thrown-twice');
      vi.advanceTimersByTime(FLIGHT_MS);
      expect(zone('T20').getAttribute('class')).toBe('thrown-thrice');
      vi.advanceTimersByTime(HOLD_MS - 1);
      expect(zone('T20').getAttribute('class')).toBe('thrown-thrice');
      vi.advanceTimersByTime(1);
      expect(volleyMessage()![1]).toBe('60');
      vi.advanceTimersByTime(800);
      expect(volleyMessage()![1]).toBe('180 !');
      expect(root.querySelectorAll('.tv-message > .effect').length).toBeGreaterThan(20);
    });

    it('volée à zéro : boule de foin, sauf avant l’ouverture en entrée double', () => {
      const end: X01Entry[] = [{ kind: 'end' }];
      play(x01(end));
      expect(root.querySelector('.tv-message > .effect > svg')).not.toBeNull();
      vi.advanceTimersByTime(2599);
      expect(volleyMessage()).toEqual(['Léa', '0', 'reste 501']);
      vi.advanceTimersByTime(1);
      expectAtRest(x01(end));
      play(x01(end, { doubleIn: true }));
      expect(root.querySelector('.tv-message > .effect')).toBeNull();
      vi.advanceTimersByTime(2000);
      expect(volleyMessage()).toBeNull();
    });

    it('volée de 100 points ou plus : félicitée, avec des éclats', () => {
      play(x01([volley(140)]));
      expect(texts('.tv-message-praise')).toEqual(['Magnifique !']);
      vi.advanceTimersByTime(300);
      expect(root.querySelectorAll('.tv-message > .effect').length).toBeGreaterThan(20);
      vi.advanceTimersByTime(2000);
      expectAtRest(x01([volley(140)]));
      play(x01([volley(99)]));
      expect(texts('.tv-message-praise')).toEqual([]);
    });

    it('raté : aucune zone allumée, la fléchette tombe', () => {
      const game = x01([dart(0)]);
      play(game);
      expect(flyingDart()).not.toBeNull();
      vi.advanceTimersByTime(FLIGHT_MS);
      expect(root.querySelector('.thrown')).toBeNull();
      expect(info(0)).toBe('0');
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    it.each([1, 2, 3, 4, 5, 6])('dernière fléchette, %i joueur(s) : le lanceur reste jusqu’au message', (count) => {
      const players = NAMES.slice(0, count);
      const game = x01([dart(20), dart(5), dart(1, 3)], {}, players);
      play(game);
      vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS - 1);
      expect(volleyMessage()).toBeNull();
      expect(row(0).classList.contains('current')).toBe(true);
      expect(score(0)).toBe('473');
      expect(info(0)).toBe('20 · 5 · T1');
      expect(zone('T1').classList.contains('thrown')).toBe(true);
      vi.advanceTimersByTime(1);
      expect(volleyMessage()).toEqual(['Léa', '28', 'reste 501']);
      vi.advanceTimersByTime(1000);
      expect(volleyMessage()).toEqual(['Léa', '28', 'reste 473']);
      expect(row(1 % count).classList.contains('current')).toBe(true);
      expect(flyingDart()).toBeNull();
      vi.advanceTimersByTime(999);
      expect(volleyMessage()).not.toBeNull();
      vi.advanceTimersByTime(1);
      expectAtRest(game);
    });

    it('bust à la deuxième fléchette : zone allumée, score de début de volée, puis message', () => {
      const game = x01([dart(20), dart(20, 3)], { start: 60 });
      play(game);
      expect(score(0)).toBe('40');
      vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS - 1);
      expect(row(0).classList.contains('current')).toBe(true);
      expect(zone('T20').classList.contains('thrown')).toBe(true);
      expect(score(0)).toBe('60');
      vi.advanceTimersByTime(1);
      expect(volleyMessage()).toEqual(['Léa', 'Bust !', 'reste 60']);
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    it('bust à la première fléchette : aucun finish proposé en attendant le message', () => {
      const suggestions = (): number => root.querySelectorAll('.aim, .tv-target-badge, .tv-finishes, .tv-finish').length;
      const game = x01([dart(20, 3)], { start: 40 });
      play(game);
      expect(suggestions()).toBeGreaterThan(0);
      for (const elapsed of [FLIGHT_MS, HOLD_MS - 1]) {
        vi.advanceTimersByTime(elapsed);
        expect(row(0).classList.contains('current')).toBe(true);
        expect(zone('T20').classList.contains('thrown')).toBe(true);
        expect(suggestions()).toBe(0);
        expect(volleyMessage()).toBeNull();
      }
      expect(score(0)).toBe('40');
      vi.advanceTimersByTime(1);
      expect(volleyMessage()).toEqual(['Léa', 'Bust !', 'reste 40']);
      expect(row(1).classList.contains('current')).toBe(true);
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    it('fléchette gagnante : plantée, puis animation de victoire', () => {
      const game = x01([dart(20, 2)], { start: 40 });
      play(game);
      vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS - 1);
      expect(celebration()).toBeNull();
      expect(root.querySelector('.tv-victory')).toBeNull();
      expect(zone('D20').classList.contains('thrown')).toBe(true);
      expect(score(0)).toBe('0');
      vi.advanceTimersByTime(1);
      expect(celebration()).not.toBeNull();
      vi.advanceTimersByTime(CELEBRATION_MS);
      expectAtRest(game);
    });

    it.each<[string, X01Entry[]]>([
      ['volée', [volley(100)]],
      ['fin de volée', [dart(20), { kind: 'end' }]],
    ])('%s : pas de fléchette, message immédiat', (_, log) => {
      play(x01(log));
      expect(started.every(({ target }) => target.closest('.tv-message'))).toBe(true);
      expect(flyingDart()).toBeNull();
      expect(volleyMessage()).not.toBeNull();
    });

    it('état d’avant pas encore reçu : il est montré pendant le vol', () => {
      tv.show(message(x01([volley(100), volley(60), dart(20)]), true));
      expect(row(0).classList.contains('current')).toBe(true);
      expect(score(0)).toBe('401');
      vi.advanceTimersByTime(FLIGHT_MS + EFFECT_MS);
      expect(score(0)).toBe('381');
    });

    it('saisies rapides : chaque fléchette part de l’état exact, la dernière laisse l’écran exact', () => {
      const log: X01Entry[] = [];
      for (const d of [dart(20, 3), dart(5), dart(1), dart(19), dart(0), dart(25, 2), dart(7)]) {
        log.push(d);
        const game = x01([...log], { start: 301 });
        tv.show(message(game, true));
        expect(root.querySelectorAll('.tv-dart')).toHaveLength(1);
        expect(volleyMessage()).toBeNull();
        // L'écran sous la fléchette est celui de la partie sans elle.
        root.querySelector('.tv-effects')!.remove();
        expectScreen(before(game));
        vi.advanceTimersByTime(200);
      }
      vi.advanceTimersByTime(FLIGHT_MS + EFFECT_MS);
      expectAtRest(x01(log, { start: 301 }));
    });
  });

  describe('Cricket', () => {
    const flash = '.tv-flash';
    const flying = (): (string | null)[] => texts('.tv-gain');

    it.each([1, 2])('marque n° %i : case allumée et trait tracé', (count) => {
      const game = cricket(marks(0, [18], count));
      play(game);
      expect(cell(0, 18).dataset.marks).toBe(String(count));
      expect(cell(0, 18).querySelector(flash)).not.toBeNull();
      const traced = started.filter((a) => a.target.tagName === 'path').map((a) => a.target);
      expect(traced).toEqual([cell(0, 18).querySelectorAll('path')[count - 1]]);
      expect(root.querySelector('.tv-ring, .tv-dart, .tv-gain')).toBeNull();
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    it('fermeture : le cercle se trace et une onde part de la case', () => {
      const game = cricket(marks(1, [20]));
      play(game);
      expect(root.querySelectorAll('.tv-ring')).toHaveLength(1);
      expect(started.some((a) => a.target === cell(1, 20).querySelectorAll('path')[2])).toBe(true);
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    /** Vol des points, puis défilement du score (ms). */
    const GAIN_MS = 750;
    const COUNT_MS = 380;

    it('points en Standard : ils volent vers le joueur, puis son score défile', () => {
      const game = cricket(marks(0, [20], 5));
      play(game);
      expect(flying()).toEqual(['+20']);
      expect(cell(0, 20).querySelector(flash)).not.toBeNull();
      expect(started.some((a) => a.target.tagName === 'path')).toBe(false);
      for (const elapsed of [0, 400, GAIN_MS - 401]) {
        vi.advanceTimersByTime(elapsed);
        expect(score(0)).toBe('20');
        expect(flying()).toEqual(['+20']);
      }
      vi.advanceTimersByTime(1);
      expect(flying()).toEqual([]);
      expect(score(0)).toBe('20');
      vi.advanceTimersByTime(COUNT_MS / 2);
      expect(Number(score(0))).toBeGreaterThan(20);
      expect(Number(score(0))).toBeLessThan(40);
      vi.advanceTimersByTime(COUNT_MS);
      expect(score(0)).toBe('40');
      expectAtRest(game);
    });

    it('points en Cut Throat : de même pour chaque adversaire qui n’a pas fermé', () => {
      const game = cricket([...marks(1, [20]), ...marks(0, [20], 5)], { variant: 'cutthroat', players: NAMES.slice(0, 4) });
      play(game);
      const scores = (): (string | null)[] => [0, 1, 2, 3].map(score);
      expect(flying()).toEqual(['+20', '+20']);
      vi.advanceTimersByTime(GAIN_MS - 1);
      expect(scores()).toEqual(['0', '0', '20', '20']);
      vi.advanceTimersByTime(1 + COUNT_MS / 2);
      const [, , third, fourth] = scores().map(Number);
      expect(third).toBeGreaterThan(20);
      expect(third).toBeLessThan(40);
      expect(fourth).toBe(third);
      vi.advanceTimersByTime(COUNT_MS);
      expect(scores()).toEqual(['0', '0', '40', '40']);
      expectAtRest(game);
    });

    it('marque gagnante avec points : la victoire attend la fin du défilement', () => {
      const all = [20, 19, 18, 17, 16, 15, 25];
      // Tom mène de 20 ; Léa a tout fermé et passe devant avec son dernier 19.
      const game = cricket([...marks(1, [20], 4), ...marks(0, all), ...marks(0, [19], 2)]);
      play(game);
      expect(score(0)).toBe('19');
      vi.advanceTimersByTime(GAIN_MS + COUNT_MS / 2);
      expect(celebration()).toBeNull();
      expect(Number(score(0))).toBeGreaterThan(19);
      expect(Number(score(0))).toBeLessThan(38);
      vi.advanceTimersByTime(COUNT_MS / 2 + 32);
      expect(celebration()).not.toBeNull();
      vi.advanceTimersByTime(CELEBRATION_MS);
      expectAtRest(game);
    });

    it('numéro fermé par tous : la colonne s’éteint case par case', () => {
      const game = cricket([...marks(0, [19]), ...marks(1, [19])]);
      play(game);
      const ghosts = started.filter((a) => a.target.classList.contains('tv-lit'));
      expect(ghosts).toHaveLength(3);
      const ends = ghosts.map((a) => a.delay + a.duration);
      expect(new Set(ends).size).toBe(3);
      expect(root.querySelectorAll('.tv-lit[aria-hidden="true"]')).toHaveLength(3);
      // Un seul exemplaire de chaque case pour qui la cherche par son numéro.
      expect(root.querySelectorAll('[data-target="19"]')).toHaveLength(3);
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    it('marque sans effet dans le journal : la case s’allume, sans trait ni points', () => {
      const game = cricket([...marks(0, [19]), ...marks(1, [19], 4)]);
      play(game);
      expect(cell(1, 19).querySelector(flash)).not.toBeNull();
      expect(started).toHaveLength(1);
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(game);
    });

    it('marque gagnante : tracée, puis animation de victoire', () => {
      const game = cricket(marks(0, [20, 19, 18, 17, 16, 15, 25]));
      play(game);
      expect(cell(0, 25).dataset.marks).toBe('3');
      expect(celebration()).toBeNull();
      vi.advanceTimersByTime(EFFECT_MS);
      expect(celebration()).not.toBeNull();
      vi.advanceTimersByTime(CELEBRATION_MS);
      expectAtRest(game);
    });
  });

  describe('interruption', () => {
    const three = x01([dart(20), dart(5), dart(1)]);
    const won = x01([dart(20, 2)], { start: 40 });
    const closed = cricket([...marks(0, [19]), ...marks(1, [19])]);
    const points = cricket(marks(0, [20], 4));

    it.each<[string, SavedGame]>([
      ['fléchette', x01([dart(20, 3)])],
      ['fin de volée', three],
      ['victoire', won],
      ['Cricket, colonne fermée', closed],
      ['Cricket, points', points],
    ])('%s : « Corriger » ou l’accueil à tout instant laisse l’écran exact', (_, game) => {
      for (const elapsed of [0, 100, 330, 400, 600, 800, 950]) {
        for (const next of [before(game), null]) {
          play(game);
          vi.advanceTimersByTime(elapsed);
          tv.show(message(next));
          expectAtRest(next);
          vi.advanceTimersByTime(CELEBRATION_MS);
          expectAtRest(next);
        }
      }
    });

    it.each([400, 900])('nouvelle marque %i ms après des points : l’ancien total est exact aussitôt', (elapsed) => {
      play(points);
      vi.advanceTimersByTime(elapsed);
      const next = cricket([...(points.log as Mark[]), { player: 1, target: 19 }]);
      tv.show(message(next, true));
      expect(texts('.tv-gain')).toEqual([]);
      expect(score(0)).toBe('20');
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(next);
    });

    it('saisie suivante pendant l’attente du message : ce message n’est pas montré', () => {
      play(three);
      vi.advanceTimersByTime(FLIGHT_MS + 100);
      const next = x01([...(three.log as X01Entry[]), dart(20)]);
      tv.show(message(next, true));
      expect(volleyMessage()).toBeNull();
      vi.advanceTimersByTime(FLIGHT_MS + EFFECT_MS);
      expect(volleyMessage()).toBeNull();
      expectAtRest(next);
    });

    it('coupure puis retour avec la même partie : rien n’est coupé ni rejoué, le message arrive', () => {
      play(three);
      vi.advanceTimersByTime(100);
      const flying = flyingDart();
      const count = started.length;
      tv.setLink('lost');
      expect(banner()).toBe('Téléphone déconnecté');
      tv.setLink('connected');
      tv.show(message(structuredClone(three)));
      expect(banner()).toBeNull();
      expect(flyingDart()).toBe(flying);
      expect(started).toHaveLength(count);
      vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS - 100);
      expect(volleyMessage()).toEqual(['Léa', '26', 'reste 501']);
      vi.advanceTimersByTime(2000);
      expectAtRest(three);
      tv.show(message(structuredClone(three)));
      expectAtRest(three);
    });

    it.each([['301 / 501', won, FLIGHT_MS + 100], ['Cricket', cricket(marks(0, [20, 19, 18, 17, 16, 15, 25])), 100]])(
      '%s, coupure en attente de la victoire : bandeau, puis victoire animée quand même',
      (_, game, elapsed) => {
        play(game);
        vi.advanceTimersByTime(elapsed);
        tv.setLink('lost');
        tv.setLink('connected');
        tv.show(message(structuredClone(game)));
        expect(celebration()).toBeNull();
        tv.setLink('lost');
        vi.advanceTimersByTime(EFFECT_MS);
        expect(celebration()).not.toBeNull();
        expect(banner()).toBe('Téléphone déconnecté');
      },
    );

    it.each(['waiting', 'outdated'] as const)('liaison « %s » : tout s’arrête, rien n’est rejoué ensuite', (link) => {
      for (const game of [three, won, closed]) {
        tv.setLink('connected');
        play(game);
        vi.advanceTimersByTime(100);
        tv.setLink(link);
        expect(root.querySelector('.tv-effects, .tv-player')).toBeNull();
        expect(started.filter((a) => a.state === 'running')).toEqual([]);
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(EFFECT_MS);
        expect(volleyMessage()).toBeNull();
        expect(celebration()).toBeNull();
      }
    });

    it('tirage au sort pendant un effet : l’effet est retiré', () => {
      play(three);
      tv.draw({ t: 'draw', players: ['Léa', 'Tom'], order: [1, 0], phase: 'reveal' });
      expect(root.querySelector('.tv-effects, .tv-player')).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('sans animation', () => {
    const first = x01([dart(20, 3)]);

    it('reprise, reconnexion ou « Corriger » : état affiché directement', () => {
      for (const game of [first, cricket(marks(0, [20], 4))]) {
        tv.show(message(game));
        expect(started).toEqual([]);
        expectAtRest(game);
      }
    });

    it('« Rétablir » : la saisie corrigée revient sans effet, la suivante est animée', () => {
      const two = x01([dart(20, 3), dart(5)]);
      tv.show(message(two));
      tv.show(message(first));
      tv.show(message(x01([])));
      tv.show(message(first, true));
      expectAtRest(first);
      tv.show(message(two, true));
      expectAtRest(two);
      tv.show(message(x01([dart(20, 3), dart(5), dart(1)]), true));
      expect(flyingDart()).not.toBeNull();
    });

    it('même partie reçue après une reconnexion, puis fléchette identique à la précédente : animée', () => {
      tv.show(message(first, true));
      vi.advanceTimersByTime(EFFECT_MS);
      tv.setLink('lost');
      tv.setLink('connected');
      tv.show(message(structuredClone(first)));
      expect(flyingDart()).toBeNull();
      const two = x01([dart(20, 3), dart(20, 3)]);
      tv.show(message(two, true));
      expect(flyingDart()).not.toBeNull();
      vi.advanceTimersByTime(EFFECT_MS);
      expectAtRest(two);
    });

    it('« Corriger » puis une autre saisie, ou « Rejouer » : animées', () => {
      tv.show(message(first));
      tv.show(message(x01([])));
      tv.show(message(x01([dart(5)]), true));
      expect(flyingDart()).not.toBeNull();
      tv.show(message(x01([dart(20, 3), dart(5)])));
      tv.show(message(x01([])));
      tv.show(message(first, true));
      expect(flyingDart()).not.toBeNull();
    });

    it.each([
      ['animations réduites', () => vi.stubGlobal('matchMedia', () => ({ matches: true }))],
      ['Element.animate indisponible', removeFakeAnimate],
    ])('%s : état affiché sans attente', (_, prepare) => {
      prepare();
      play(first);
      expectAtRest(first);
      play(cricket(marks(0, [20], 4)));
      expectAtRest(cricket(marks(0, [20], 4)));
      play(x01([dart(20), dart(5), dart(1)]));
      expect(volleyMessage()).toEqual(['Léa', '26', 'reste 475']);
      expect(started).toEqual([]);
    });
  });
});

describe('liaison', () => {
  const notice = 'Téléphone déconnecté';

  it('aucun téléphone : code en grand et adresse de l’application', () => {
    tv.setLink('waiting');
    expect(texts('.tv-code')).toEqual(['482915']);
    expect(root.textContent).toContain(`ouvrez ${location.host}`);
    expect(root.querySelector('.tv-logo')).not.toBeNull();
    tv.setCode('111222');
    expect(texts('.tv-code')).toEqual(['111222']);
  });

  it('téléphone relié sans partie', () => {
    tv.show(message(null));
    expect(root.textContent).toContain('Téléphone connecté. Lancez une partie.');
    expect(root.querySelector('.tv-player')).toBeNull();
  });

  it('liaison perdue : les scores restent, avec un bandeau retiré au retour', () => {
    tv.show(message(x01([volley(100)])));
    expect(banner()).toBeNull();
    tv.setLink('lost');
    expect(score(0)).toBe('401');
    expect(banner()).toBe(notice);
    tv.setLink('connected');
    expect(score(0)).toBe('401');
    expect(banner()).toBeNull();
  });

  it('liaison perdue sans partie : retour au code', () => {
    tv.show(message(null));
    tv.setLink('lost');
    expect(texts('.tv-code')).toEqual(['482915']);
  });

  it('pas d’internet : écran dédié, ou bandeau si une partie est affichée', () => {
    tv.setLink('offline');
    expect(root.textContent).toContain('Pas de connexion internet');
    tv.setLink('connected');
    tv.show(message(x01([volley(100)])));
    tv.setLink('offline');
    expect(score(0)).toBe('401');
    expect(banner()).toBe('Pas de connexion internet');
  });

  it('versions incompatibles : demande de mise à jour, à la place des scores', () => {
    tv.show(message(x01([volley(100)])));
    tv.setLink('outdated');
    expect(root.textContent).toContain('Mettez à jour l’application sur le téléphone');
    expect(root.querySelector('.tv-player')).toBeNull();
  });

  it('un changement de liaison ne rejoue ni message ni animation', () => {
    tv.show(message(x01([volley(100)]), true));
    vi.advanceTimersByTime(2000);
    tv.setLink('lost');
    tv.setLink('connected');
    expect(volleyMessage()).toBeNull();
    tv.show(message(x01([volley(40, true)], { start: 40 }), true));
    tv.setLink('lost');
    tv.setLink('outdated');
    tv.setLink('connected');
    expect(texts('.tv-winner')).toEqual(['Léa']);
    expect(celebration()).toBeNull();
  });

  it('« waiting » oublie la partie : le téléphone suivant part de « Lancez une partie »', () => {
    tv.show(message(x01([volley(100)])));
    tv.setLink('waiting');
    expect(texts('.tv-code')).toEqual(['482915']);
    tv.setLink('connected');
    expect(root.textContent).toContain('Téléphone connecté. Lancez une partie.');
    expect(root.querySelector('.tv-player')).toBeNull();
  });
});

it('mise à l’échelle : la plus petite des deux dimensions de la fenêtre', () => {
  const resize = (width: number, height: number): string => {
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
    window.dispatchEvent(new Event('resize'));
    return root.querySelector<HTMLElement>('.tv')!.style.getPropertyValue('--scale');
  };
  expect(resize(1920, 1080)).toBe('2');
  expect(Number(resize(960, 480))).toBeCloseTo(0.889, 3);
  expect(resize(480, 540)).toBe('0.5');
});
