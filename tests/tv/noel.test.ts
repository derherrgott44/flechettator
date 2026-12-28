import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import type { Mark } from '../../src/cricket/types';
import type { KillerEntry } from '../../src/killer/types';
import { SCHEMA_VERSION, type SavedGame } from '../../src/storage';
import { TV_PROTOCOL, type DrawMessage, type NumbersMessage } from '../../src/tv/protocol';
import { createTvScreen, type TvScreen } from '../../src/tv/screens';
import type { Dart, X01Entry } from '../../src/x01/types';
import { loadFirstScenes } from './first-scenes';
import { fakeAnimate, removeFakeAnimate } from './fake-animate';
import { fakeCanvas } from './fake-canvas';

const IN_SEASON = new Date(2026, 11, 24);
const OFF_SEASON = new Date(2026, 5, 1);
/** Vol d'une fléchette, attente de la dernière d'une volée, message de volée, durée maximale de « Ho ho ho ! » (ms). */
const FLIGHT_MS = 330;
const HOLD_MS = 500;
const MESSAGE_MS = 2000;
const HO_MS = 1200;
/** Durée au bout de laquelle toute animation de victoire est finie (ms). */
const CELEBRATION_MS = 9000;

let root: HTMLElement;
let tv: TvScreen;

/** Crée l'écran à la date `now`, sans téléphone. */
function open(now: Date): void {
  vi.setSystemTime(now);
  root.replaceChildren();
  tv = createTvScreen(root);
  tv.setCode('482915');
}

beforeEach(() => {
  // Animation de victoire tirée : la dernière possible, donc le traîneau avec le thème.
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
  vi.useFakeTimers();
  fakeCanvas();
  fakeAnimate();
  localStorage.clear();
  document.documentElement.className = '';
  document.body.innerHTML = '<main></main>';
  root = document.querySelector('main')!;
  open(OFF_SEASON);
  tv.setLink('connected');
});

afterEach(() => {
  removeFakeAnimate();
  document.documentElement.className = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** État reçu du téléphone ; `noel` null : téléphone d'avant le thème. */
function show(game: SavedGame | null, { live = false, noel = true }: { live?: boolean; noel?: boolean | null } = {}): void {
  tv.show({ t: 'state', v: TV_PROTOCOL, game, live, ...(noel === null ? {} : { noel }) });
}

function x01(log: X01Entry[], start = 301): SavedGame {
  const settings = { start, doubleIn: false, doubleOut: true };
  return { v: SCHEMA_VERSION, game: 'x01', players: ['Léa', 'Tom'], settings, log };
}

function cricket(log: Mark[]): SavedGame {
  return { v: SCHEMA_VERSION, game: 'cricket', players: ['Léa', 'Tom'], log, numbers: classicNumbers(), variant: 'standard' };
}

/** Partie de Killer à 3, 5 vies ; Léa a le 8, Tom le 15, Zoé le 3. */
function killer(log: KillerEntry[]): SavedGame {
  const { players, numbers, settings } = NUMBERS;
  return { v: SCHEMA_VERSION, game: 'killer', players, numbers, settings, log };
}

function dart(segment: number, multiplier: Dart['multiplier'] = 1): Dart {
  return { kind: 'dart', segment, multiplier };
}

const BULL = dart(25, 2);
const DRAW: DrawMessage = { t: 'draw', players: ['Léa', 'Tom'], order: [1, 0], phase: 'reveal' };
const NUMBERS: NumbersMessage = {
  t: 'numbers',
  players: ['Léa', 'Tom', 'Zoé'],
  numbers: [8, 15, 3],
  settings: { lives: 5, doublesOnly: false },
};

/** Montre la partie sans sa dernière saisie, puis cette saisie en direct. */
function play(game: SavedGame, noel: boolean | null = true): void {
  show({ ...game, log: game.log.slice(0, -1) } as SavedGame, { noel });
  show(game, { live: true, noel });
}

function decor(): Element | null {
  const found = root.querySelectorAll('.tv > .tv-noel');
  expect(found.length).toBeLessThan(2);
  return found[0] ?? null;
}

/** Vrai si tout le thème est en place, faux s'il n'en reste rien. */
function themed(): boolean {
  const on = decor() !== null;
  expect(document.documentElement.classList.contains('noel')).toBe(on);
  if (!on) expect(root.querySelector('.tv-noel, .garland, .snow, .noel-ground, .tv-wreath, .tv-snowcap')).toBeNull();
  return on;
}

/** Vrai si la neige est retirée et la guirlande arrêtée (`tv.css`). */
function still(): boolean {
  return decor()!.classList.contains('still');
}

function ho(): string | null {
  return root.querySelector('.tv-ho')?.textContent ?? null;
}

describe('quand', () => {
  it.each([[IN_SEASON, true], [OFF_SEASON, false]])('sans téléphone : date de la télé (%s)', (now, on) => {
    open(now);
    expect(themed()).toBe(on);
  });

  it.each([
    [IN_SEASON, true, true],
    [IN_SEASON, false, false],
    [IN_SEASON, null, true],
    [OFF_SEASON, true, true],
    [OFF_SEASON, false, false],
    [OFF_SEASON, null, false],
  ])('téléphone relié (%s, noel : %s) : %s', (now, noel, on) => {
    open(now);
    tv.setLink('connected');
    for (const game of [null, x01([]), cricket([]), x01([BULL], 50)]) {
      show(game, { noel });
      expect(themed()).toBe(on);
    }
  });

  it('coupé puis remis sur l’accueil : la télé change aussitôt, et garde le choix à la partie suivante', () => {
    open(IN_SEASON);
    tv.setLink('connected');
    show(null);
    show(null, { noel: false });
    expect(themed()).toBe(false);
    show(x01([]), { noel: false });
    expect(themed()).toBe(false);
    show(null);
    expect(themed()).toBe(true);
  });

  it('tirage au sort et liaison perdue en pleine partie : dernier choix reçu', () => {
    open(IN_SEASON);
    tv.setLink('connected');
    show(null, { noel: false });
    tv.draw(DRAW);
    expect(themed()).toBe(false);
    tv.setLink('lost');
    expect(themed()).toBe(false);
    tv.setLink('connected');
    show(x01([]), { noel: false });
    tv.setLink('lost');
    expect(themed()).toBe(false);
  });

  it.each(['waiting', 'lost', 'offline', 'outdated'] as const)('plus de téléphone ni de partie (%s) : date de la télé', (link) => {
    open(IN_SEASON);
    tv.setLink('connected');
    show(null, { noel: false });
    tv.setLink(link);
    expect(themed()).toBe(true);
  });

  it('coupé pendant un effet ou une victoire : tout le décor part, l’écran est celui sans thème', () => {
    for (const game of [x01([dart(20)]), x01([dart(20, 2)], 40), cricket([{ player: 0, target: 20 }])]) {
      for (const elapsed of [100, 400, 900]) {
        localStorage.clear();
        // Par l'accueil : sinon la saisie, déjà vue, passerait pour un « Rétablir » et ne serait pas animée.
        show(null);
        play(game);
        vi.advanceTimersByTime(elapsed);
        const won = game.game === 'x01' && game.settings.start === 40 && elapsed === 900;
        expect(root.querySelector('.tv-sleigh') !== null).toBe(won);
        show(game, { noel: false });
        expect(themed()).toBe(false);
        expect(root.querySelector('.tv-effects, .tv-celebration')).toBeNull();
        expect(vi.getTimerCount()).toBe(0);
      }
    }
  });

  it('coupé au moment d’une saisie : l’effet part d’un écran sans décor', () => {
    show(x01([dart(20)]));
    show(x01([dart(20), dart(5)]), { live: true, noel: false });
    expect(root.querySelector('.tv-dart')).not.toBeNull();
    expect(themed()).toBe(false);
    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(themed()).toBe(false);
  });
});

describe('décor', () => {
  it('ignoré des lecteurs d’écran : guirlande, neige et sol', () => {
    show(null);
    expect(decor()!.getAttribute('aria-hidden')).toBe('true');
    expect(decor()!.querySelectorAll('.garland, .snow, .noel-ground')).toHaveLength(3);
  });

  it('jamais retiré du document d’un affichage à l’autre : la neige ne repart pas du début', async () => {
    show(null);
    const first = decor()!;
    const removed: Node[] = [];
    const observer = new MutationObserver((list) => list.forEach((m) => removed.push(...m.removedNodes)));
    observer.observe(root, { childList: true, subtree: true });
    show(x01([]));
    play(x01([dart(20), dart(5), dart(1)]));
    vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS + MESSAGE_MS);
    play(cricket([{ player: 0, target: 20 }]));
    tv.draw(DRAW);
    play(x01([dart(20, 2)], 40));
    vi.advanceTimersByTime(CELEBRATION_MS);
    tv.setLink('lost');
    vi.setSystemTime(IN_SEASON);
    tv.setLink('waiting');
    tv.setLink('connected');
    show(null);
    await Promise.resolve();
    expect(removed.length).toBeGreaterThan(0);
    expect(removed.includes(first)).toBe(false);
    observer.disconnect();
  });

  it('derrière le contenu', () => {
    for (const game of [null, x01([]), cricket([]), x01([BULL], 50)]) {
      show(game);
      expect(root.querySelector('.tv')!.firstElementChild).toBe(decor());
    }
  });

  it('couronne autour de la cible en 301, gardée pendant l’effet ; neige sur la grille au Cricket', () => {
    show(x01([]));
    const wreath = root.querySelector('.tv-target > .tv-wreath')!;
    expect(wreath).not.toBeNull();
    show(x01([dart(20)]), { live: true });
    vi.advanceTimersByTime(FLIGHT_MS);
    expect(root.querySelector('.thrown')).not.toBeNull();
    expect(root.querySelector('.tv-wreath')).toBe(wreath);
    expect(root.querySelector('.tv-snowcap')).toBeNull();
    show(cricket([]));
    expect(root.querySelectorAll('.tv-snowcap[aria-hidden="true"]')).toHaveLength(1);
    expect(root.querySelector('.tv-wreath')).toBeNull();
  });
});

describe('neige retirée', () => {
  it('au repos : elle tombe', () => {
    for (const game of [null, x01([dart(20)]), cricket([]), x01([BULL], 50)]) {
      show(game);
      expect(still()).toBe(false);
    }
  });

  it.each<[string, SavedGame]>([
    ['fléchette', x01([dart(20)])],
    ['marque de Cricket', cricket([{ player: 0, target: 20 }])],
  ])('%s : elle continue de tomber', (_, game) => {
    play(game);
    expect(root.querySelector('.tv-effects')).not.toBeNull();
    for (const elapsed of [0, 100, FLIGHT_MS, CELEBRATION_MS]) {
      vi.advanceTimersByTime(elapsed);
      expect(still()).toBe(false);
    }
  });

  it('message de volée : elle continue de tomber', () => {
    play(x01([dart(20), dart(5), dart(1)]));
    expect(still()).toBe(false);
    vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS);
    expect(root.querySelector('.tv-message')).not.toBeNull();
    expect(still()).toBe(false);
    vi.advanceTimersByTime(MESSAGE_MS - 1);
    expect(still()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(root.querySelector('.tv-message')).toBeNull();
    expect(still()).toBe(false);
  });

  it('victoire : reprise sur l’écran final', () => {
    play(x01([dart(20, 2)], 40));
    vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS + 100);
    expect(root.querySelector('.tv-celebration')).not.toBeNull();
    expect(still()).toBe(true);
    vi.advanceTimersByTime(CELEBRATION_MS);
    expect(root.querySelector('.tv-winner')).not.toBeNull();
    expect(still()).toBe(false);
  });

  it('tirage au sort : reprise à l’état suivant', () => {
    show(null);
    tv.draw(DRAW);
    expect(still()).toBe(true);
    show(x01([]));
    expect(still()).toBe(false);
  });

  it.each([true, false])('numéros du Killer : reprise à la partie (animations chargées : %s)', async (loaded) => {
    if (loaded) await loadFirstScenes();
    else removeFakeAnimate();
    show(killer([]));
    expect(still()).toBe(false);
    tv.numbers(NUMBERS);
    for (const elapsed of [0, 2000, 4000]) {
      vi.advanceTimersByTime(elapsed);
      expect(still()).toBe(true);
    }
    show(killer([]));
    expect(still()).toBe(false);
  });

  it('Killer : elle tombe pendant une attaque, pas pendant l’élimination ni le duel', async () => {
    await loadFirstScenes();
    play(killer([dart(8), dart(15, 3), dart(15, 2)]));
    expect(root.querySelector('.tv-effects')).not.toBeNull();
    expect(still()).toBe(false);
    vi.advanceTimersByTime(1500);
    for (let t = 0; t < 4100 + 2500; t += 100) {
      expect(still()).toBe(true);
      vi.advanceTimersByTime(100);
    }
    expect(root.querySelector('.tv-effects')).toBeNull();
    expect(still()).toBe(false);
  });

  it('Killer, élimination interrompue : reprise aussitôt', async () => {
    await loadFirstScenes();
    for (const next of [null, killer([dart(8), dart(15, 3)])]) {
      play(killer([dart(8), dart(15, 3), dart(15, 2)]));
      vi.advanceTimersByTime(2000);
      expect(still()).toBe(true);
      show(next);
      expect(still()).toBe(false);
    }
  });

  it.each<[string, SavedGame, number]>([
    ['victoire', x01([dart(20, 2)], 40), 2000],
  ])('interrompue (%s) : reprise aussitôt', (_, game, elapsed) => {
    for (const next of [null, { ...game, log: game.log.slice(0, -1) } as SavedGame]) {
      play(game);
      vi.advanceTimersByTime(elapsed);
      expect(still()).toBe(true);
      show(next);
      expect(still()).toBe(false);
    }
    vi.setSystemTime(IN_SEASON);
    show(null);
    play(game);
    vi.advanceTimersByTime(elapsed);
    expect(still()).toBe(true);
    tv.setLink('waiting');
    expect(still()).toBe(false);
  });

  it('liaison coupée puis rétablie pendant la victoire : toujours retirée', () => {
    const game = x01([dart(20, 2)], 40);
    play(game);
    vi.advanceTimersByTime(2000);
    expect(still()).toBe(true);
    tv.setLink('lost');
    tv.setLink('connected');
    show(structuredClone(game));
    expect(still()).toBe(true);
  });
});

describe('« Ho ho ho ! »', () => {
  it('à l’impact dans le bull, 1,2 s au plus', () => {
    play(x01([BULL]));
    vi.advanceTimersByTime(FLIGHT_MS - 1);
    expect(ho()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(ho()).toMatch(/^Ho ho ho\s!$/);
    expect(root.querySelector('.tv-ho')!.closest('[aria-hidden="true"]')).not.toBeNull();
    vi.advanceTimersByTime(HO_MS - 1);
    expect(ho()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(ho()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([[false, 700], [true, HO_MS]])('bull qui n’est pas la dernière fléchette, thème %s : effet fini %i ms après l’impact', (noel, duration) => {
    play(x01([BULL]), noel);
    vi.advanceTimersByTime(FLIGHT_MS + duration - 1);
    expect(root.querySelector('.tv-effects')).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(root.querySelector('.tv-effects')).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('troisième fléchette : jusqu’au message, qui n’est pas retardé', () => {
    play(x01([dart(20), dart(5), BULL]));
    vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS - 1);
    expect(ho()).not.toBeNull();
    expect(root.querySelector('.tv-message')).toBeNull();
    vi.advanceTimersByTime(1);
    expect(ho()).toBeNull();
    expect(root.querySelector('.tv-message')).not.toBeNull();
  });

  /** Joue `game` jusqu'au bout ; vrai si « Ho ho ho ! » est apparu. */
  function cheered(game: SavedGame, noel: boolean | null = true): boolean {
    play(game, noel);
    let seen = false;
    for (let t = 0; t < 3000; t += 10) {
      vi.advanceTimersByTime(10);
      seen ||= ho() !== null;
    }
    return seen;
  }

  it.each<[string, SavedGame, boolean | null]>([
    ['25 simple', x01([dart(25)]), true],
    ['autre double', x01([dart(20, 2)]), true],
    ['raté', x01([dart(0)]), true],
    ['volée de 50 saisie en total', x01([{ kind: 'volley', total: 50 }]), true],
    ['fléchette gagnante', x01([BULL], 50), true],
    ['bust', x01([BULL], 40), true],
    ['bust en troisième fléchette', x01([dart(1), dart(1), BULL], 50), true],
    ['Cricket', cricket([{ player: 0, target: 25 }]), true],
    ['thème coupé', x01([BULL]), false],
    ['téléphone ancien, hors période', x01([BULL]), null],
  ])('jamais : %s', (_, game, noel) => {
    expect(cheered(game, noel)).toBe(false);
  });

  it('animations réduites : jamais', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(cheered(x01([BULL]))).toBe(false);
  });

  it('« Corriger » le retire, « Rétablir » ne le rejoue pas', () => {
    play(x01([BULL]));
    vi.advanceTimersByTime(FLIGHT_MS + 100);
    show(x01([]));
    expect(ho()).toBeNull();
    show(x01([BULL]), { live: true });
    vi.advanceTimersByTime(FLIGHT_MS + 100);
    expect(ho()).toBeNull();
  });

  it.each<[string, () => void]>([
    ['fléchette suivante', () => show(x01([BULL, dart(20)]), { live: true })],
    ['fin de volée', () => show(x01([BULL, { kind: 'end' }]), { live: true })],
    ['accueil', () => show(null)],
    ['tirage au sort', () => tv.draw(DRAW)],
    ['liaison incompatible', () => tv.setLink('outdated')],
  ])('retiré aussitôt : %s', (_, next) => {
    play(x01([BULL]));
    vi.advanceTimersByTime(FLIGHT_MS + 100);
    expect(ho()).not.toBeNull();
    next();
    expect(ho()).toBeNull();
    vi.advanceTimersByTime(3000);
    expect(ho()).toBeNull();
  });
});

describe('traîneau', () => {
  /** Joue une victoire en tirant toujours la dernière animation possible ; vrai si c'est le traîneau. */
  function sleighDrawn(noel: boolean): boolean {
    localStorage.clear();
    play(x01([dart(20, 2)], 40), noel);
    vi.advanceTimersByTime(FLIGHT_MS + HOLD_MS + 100);
    const drawn = root.querySelector('.tv-celebration .tv-sleigh') !== null;
    show(null, { noel });
    expect(root.querySelector('.tv-celebration')).toBeNull();
    return drawn;
  }

  it('proposé avec le thème seulement', () => {
    expect(sleighDrawn(true)).toBe(true);
    expect(sleighDrawn(false)).toBe(false);
  });
});
