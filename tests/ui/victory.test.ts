import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type GameNumbers, classicNumbers, isValidTargets } from '../../src/cricket/numbers';
import type { Mark, Target } from '../../src/cricket/types';
import { fr } from '../../src/i18n/fr';
import type { KillerEntry, KillerSettings } from '../../src/killer/types';
import { releaseScreen } from '../../src/platform';
import {
  loadGame,
  loadX01Preferences,
  saveGame,
  saveKillerGame,
  saveNumbersSettings,
  saveRandomOrder,
  saveVariant,
  saveX01Game,
  saveX01Preferences,
} from '../../src/storage';
import type { DrawMessage, NumbersMessage } from '../../src/tv/protocol';
import { onPublish } from '../../src/tv/publish';
import { onVictory } from '../../src/ui/game';
import { onKillerVictory } from '../../src/ui/killer-game';
import { NUMBERS_MS } from '../../src/ui/killer-numbers';
import { currentScreen, navigate } from '../../src/ui/router';
import { nextNumbers, showKillerVictory, showVictory, showX01Victory } from '../../src/ui/victory';
import { onX01Victory } from '../../src/ui/x01-game';
import type { X01Settings } from '../../src/x01/types';
import { installCloseWatcher, pressBack } from './fake-close-watcher';

let app: HTMLElement;

/** Marques qui ferment tous les numéros de J0, sauf la dernière marque du Bull. */
const ALMOST_WON: Mark[] = ([20, 19, 18, 17, 16, 15, 25] as Target[]).flatMap((target) =>
  [0, 1, 2].map(() => ({ player: 0, target })),
).slice(0, -1);

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
  onVictory(showVictory);
});

afterEach(() => {
  onVictory(null);
  releaseScreen();
  delete (navigator as { wakeLock?: unknown }).wakeLock;
});

/** Simule `navigator.wakeLock` et renvoie la fonction de relâche de chaque verrou obtenu. */
function fakeWakeLock() {
  const releases: ReturnType<typeof vi.fn>[] = [];
  const api = {
    request: vi.fn(async () => {
      const release = vi.fn(async () => {});
      releases.push(release);
      return { release };
    }),
  };
  Object.defineProperty(navigator, 'wakeLock', { value: api, configurable: true });
  return releases;
}

/** Laisse aboutir la demande de verrou d'écran lancée au rendu. */
async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

function click(selector: string): void {
  const el = app.querySelector<HTMLButtonElement>(selector);
  if (!el) throw new Error(`introuvable : ${selector}`);
  el.click();
}

/** Ouvre une partie Léa/Tom où Léa n'a plus qu'une marque de Bull à poser. */
function startAlmostWon(): void {
  saveGame({ players: ['Léa', 'Tom'], log: [...ALMOST_WON, { player: 1, target: 20 }], numbers: classicNumbers() });
  navigate('game');
}

/** Pose la marque gagnante de Léa. */
function win(): void {
  click('button.cell[data-player="0"][data-target="25"]');
}

function savedGame() {
  const saved = loadGame();
  if (saved.status !== 'ok' || saved.game.game !== 'cricket') throw new Error('aucune partie sauvegardée');
  return saved.game;
}

/** Contexte 2D factice : jsdom ne sait pas dessiner dans un canvas. */
function fakeCanvas(): void {
  const ctx = new Proxy({}, { get: (target, key) => (key in target ? (target as never)[key] : () => {}) });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
}

/** Simule la préférence système « réduire les animations ». */
function reducedMotion(reduce: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ matches: reduce && query.includes('reduce') }),
  });
}

describe('confettis de victoire', () => {
  beforeEach(fakeCanvas);
  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('sont lancés quand une marque donne la victoire', () => {
    startAlmostWon();
    win();
    const canvas = app.querySelector('#victory #confetti');
    expect(canvas).not.toBeNull();
    expect(canvas?.getAttribute('aria-hidden')).toBe('true');
  });

  it('sont lancés quand « Rétablir » redonne la victoire', () => {
    startAlmostWon();
    win();
    click('#victory-undo');
    click('#redo');
    expect(app.querySelector('#victory #confetti')).not.toBeNull();
  });

  it('ne sont pas relancés en reprenant une partie déjà gagnée', () => {
    saveGame({ players: ['Léa', 'Tom'], log: [...ALMOST_WON, { player: 0, target: 25 }], numbers: classicNumbers() });
    navigate('game');
    expect(app.querySelector('#victory')).not.toBeNull();
    expect(app.querySelector('#confetti')).toBeNull();
  });

  it('sont omis si le système demande de réduire les animations', () => {
    reducedMotion(true);
    startAlmostWon();
    win();
    expect(app.querySelector('#victory')).not.toBeNull();
    expect(app.querySelector('#confetti')).toBeNull();
  });
});

describe('écran de victoire', () => {
  it('s’affiche avec le gagnant et les scores quand une marque donne la victoire', () => {
    startAlmostWon();
    expect(app.querySelector('#victory')).toBeNull();
    win();
    const overlay = app.querySelector('#victory');
    expect(overlay).not.toBeNull();
    expect(overlay!.querySelector('.winner-name')?.textContent).toBe('Léa');
    expect(overlay!.textContent).toContain('Tom');
    expect(overlay!.querySelectorAll('.final-score')).toHaveLength(2);
    // Pas d'en-tête de colonnes au Cricket (une seule valeur, titrée « Scores finaux »).
    expect(overlay!.querySelector('.final-score-head')).toBeNull();
    expect(overlay!.querySelectorAll('ul.final-scores > li')).toHaveLength(2);
  });

  it('« Corriger » retire la dernière marque, ferme l’écran et rend la grille jouable', () => {
    startAlmostWon();
    win();
    const before = savedGame().log.length;
    expect(app.querySelector('#victory-undo')?.textContent).toBe('Corriger');
    click('#victory-undo');
    expect(app.querySelector('#victory')).toBeNull();
    expect(savedGame().log).toHaveLength(before - 1);
    click('button.cell[data-player="1"][data-target="19"]');
    expect(savedGame().log).toHaveLength(before);
    expect(app.querySelector('#victory')).toBeNull();
  });

  it('se rouvre en regagnant après une annulation', () => {
    startAlmostWon();
    win();
    click('#victory-undo');
    win();
    expect(app.querySelectorAll('#victory')).toHaveLength(1);
  });

  it('relâche le verrou d’écran à l’affichage et le reprend avec « Corriger »', async () => {
    const releases = fakeWakeLock();
    startAlmostWon();
    await flush();
    expect(releases).toHaveLength(1);
    win();
    expect(releases[0]).toHaveBeenCalled();

    click('#victory-undo');
    await flush();
    expect(releases).toHaveLength(2);
    expect(releases[1]).not.toHaveBeenCalled();
  });

  it('« Rejouer » relâche l’écran et repart d’un journal vide avec les mêmes joueurs', async () => {
    const releases = fakeWakeLock();
    startAlmostWon();
    await flush();
    win();
    click('#victory-undo');
    await flush();
    win();
    expect(releases).toHaveLength(2);
    expect(releases.every((release) => release.mock.calls.length > 0)).toBe(true);
    click('#replay');
    await flush();
    expect(releases).toHaveLength(3);
    expect(releases[2]).not.toHaveBeenCalled();
    expect(savedGame()).toEqual({ v: 5, game: 'cricket', players: ['Léa', 'Tom'], log: [], numbers: classicNumbers(), variant: 'standard' });
    expect(currentScreen()).toBe('game');
    expect(app.querySelector('#victory')).toBeNull();
    expect(app.querySelectorAll('button.cell')).toHaveLength(14);
  });

  it('Cricket : pas de temps forts', () => {
    startAlmostWon();
    win();
    expect(app.querySelector('#victory')).not.toBeNull();
    expect(app.querySelector('.highlights')).toBeNull();
  });

  it('« Rejouer » avec l’ordre aléatoire tire un nouvel ordre avec une animation', async () => {
    vi.useFakeTimers();
    try {
      saveRandomOrder(true);
      startAlmostWon();
      win();
      // random() = 0 : Fisher-Yates sur 2 joueurs → [1, 0] → Tom, Léa.
      vi.spyOn(Math, 'random').mockReturnValue(0);
      click('#replay');
      expect(app.querySelector('.order-reveal h2')?.textContent).toBe('Tirage au sort…');
      expect([...app.querySelectorAll('.order-reveal .shuffling li')].map((li) => li.textContent)).toEqual([
        'Léa',
        'Tom',
      ]);
      expect(app.querySelector('#victory .victory-panel')?.hasAttribute('inert')).toBe(true);
      await vi.advanceTimersByTimeAsync(2600);
      expect([...app.querySelectorAll('.order-reveal li')].map((li) => li.textContent)).toEqual([
        'Tom',
        'Léa',
      ]);
      await vi.runAllTimersAsync();
      expect(currentScreen()).toBe('game');
      expect(app.querySelector('#victory')).toBeNull();
      expect(savedGame()).toEqual({ v: 5, game: 'cricket', players: ['Tom', 'Léa'], log: [], numbers: classicNumbers(), variant: 'standard' });
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it('« Rejouer » annonce le tirage à l’écran relié, seulement avec l’ordre aléatoire', async () => {
    vi.useFakeTimers();
    /** Phases de tirage et états envoyés, dans l'ordre. */
    const sent: (DrawMessage | 'état')[] = [];
    try {
      startAlmostWon();
      win();
      vi.spyOn(Math, 'random').mockReturnValue(0);
      onPublish((message) => sent.push(message.t === 'draw' ? message : 'état'));
      const draw = { t: 'draw', players: ['Léa', 'Tom'], order: [1, 0] };
      click('#replay');
      expect(sent.splice(0)).toEqual(['état']);

      saveRandomOrder(true);
      startAlmostWon();
      win();
      sent.length = 0;
      click('#replay');
      expect(sent.splice(0)).toEqual([{ ...draw, phase: 'shuffle' }]);
      await vi.advanceTimersByTimeAsync(2600);
      expect(sent.splice(0)).toEqual([{ ...draw, phase: 'reveal' }]);
      await vi.advanceTimersByTimeAsync(3000);
      expect(sent).toEqual(['état']);
      expect(savedGame().players).toEqual(['Tom', 'Léa']);
    } finally {
      onPublish(null);
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it.each([
    ['le mélange', 1000, ['shuffle', null]],
    ['l’annonce de l’ordre', 3000, ['shuffle', 'reveal', null]],
  ])('« Rejouer », Retour pendant %s : accueil, partie gagnée gardée, l’écran relié quitte le tirage', async (_, ms, expected) => {
    vi.useFakeTimers();
    installCloseWatcher();
    const sent: unknown[] = [];
    try {
      saveRandomOrder(true);
      startAlmostWon();
      win();
      const won = savedGame();
      onPublish((message) => sent.push(message.t === 'draw' ? message.phase : message.t === 'state' && message.game));
      click('#replay');
      await vi.advanceTimersByTimeAsync(ms);
      pressBack();
      await vi.runAllTimersAsync();
      expect(currentScreen()).toBe('home');
      expect(savedGame()).toEqual(won);
      expect(sent).toEqual(expected);
    } finally {
      onPublish(null);
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('Retour relâche le verrou d’écran repris par « Corriger » puis la victoire', async () => {
    const releases = fakeWakeLock();
    installCloseWatcher();
    try {
      startAlmostWon();
      await flush();
      win();
      click('#victory-undo');
      win();
      pressBack();
      await flush();
      expect(currentScreen()).toBe('home');
      expect(releases.every((release) => release.mock.calls.length > 0)).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('« Rejouer » en Au choix garde les cases de la partie, pas le réglage', () => {
    const custom: GameNumbers = { mode: 'custom', includeBull: false, targets: [14, 9, 6, 5, 3, 2, 1] };
    saveNumbersSettings({ mode: 'random', custom: [20], includeBull: true });
    const log: Mark[] = custom.targets.flatMap((target) => [0, 1, 2].map(() => ({ player: 0, target })));
    saveGame({ players: ['Léa', 'Tom'], log, numbers: custom });
    navigate('game');
    click('#replay');
    expect(savedGame()).toEqual({ v: 5, game: 'cricket', players: ['Léa', 'Tom'], log: [], numbers: custom, variant: 'standard' });
  });

  it('reprise et Rejouer gardent la variante de la partie (évolution V1.5)', () => {
    saveVariant('standard');
    saveGame({
      players: ['Léa', 'Tom'],
      log: [...ALMOST_WON, { player: 1, target: 20 }],
      numbers: classicNumbers(),
      variant: 'cutthroat',
    });
    navigate('game');
    navigate('game');
    win();
    expect(savedGame().variant).toBe('cutthroat');
    expect(app.querySelector('#victory')).not.toBeNull();
    click('#replay');
    expect(savedGame()).toEqual({
      v: 5,
      game: 'cricket',
      players: ['Léa', 'Tom'],
      log: [],
      numbers: classicNumbers(),
      variant: 'cutthroat',
    });
    expect(app.querySelector('.variant-banner')).not.toBeNull();
  });

  it('« Nouvelle partie » relâche l’écran, efface la sauvegarde et ouvre la préparation', async () => {
    const releases = fakeWakeLock();
    startAlmostWon();
    await flush();
    win();
    click('#victory-undo');
    await flush();
    win();
    click('#new-game');
    await flush();
    expect(releases).toHaveLength(2);
    expect(releases.every((release) => release.mock.calls.length > 0)).toBe(true);
    expect(loadGame().status).toBe('none');
    expect(currentScreen()).toBe('setup');
  });

  it('« Corriger » vibre et fait clignoter la case de la marque gagnante (évolution V1.2)', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    try {
      startAlmostWon();
      win();
      vibrate.mockClear();
      click('#victory-undo');
      expect(vibrate).toHaveBeenCalledTimes(1);
      expect(
        app.querySelector('button.cell[data-player="0"][data-target="25"]')!.classList.contains('flash-b'),
      ).toBe(true);
    } finally {
      delete (navigator as { vibrate?: unknown }).vibrate;
    }
  });

  it('« Rétablir » après « Corriger » depuis la victoire rouvre l’écran de victoire', () => {
    startAlmostWon();
    win();
    const won = savedGame().log;
    click('#victory-undo');
    const redo = app.querySelector<HTMLButtonElement>('#redo')!;
    expect(redo.disabled).toBe(false);
    redo.click();
    expect(savedGame().log).toEqual(won);
    expect(app.querySelectorAll('#victory')).toHaveLength(1);
    expect(app.querySelector('#victory .winner-name')?.textContent).toBe('Léa');
    expect(redo.disabled).toBe(true);
  });

  it('« Rétablir » de la marque gagnante corrigée sur l’écran de partie déclenche la victoire', () => {
    startAlmostWon();
    win();
    click('#victory-undo');
    win();
    click('#victory-undo');
    click('#undo');
    expect(app.querySelector('#victory')).toBeNull();
    click('#redo');
    expect(app.querySelector('#victory')).toBeNull();
    click('#redo');
    expect(app.querySelectorAll('#victory')).toHaveLength(1);
  });

  it('affiche un picto SVG décoratif devant « Corriger »', () => {
    startAlmostWon();
    win();
    const svg = app.querySelector('#victory-undo svg');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(app.querySelector('#victory-undo')!.firstChild).toBe(svg);
    expect(app.querySelector('#victory-undo')?.textContent).toBe('Corriger');
  });

  it('se réaffiche à la reprise d’une partie gagnée sauvegardée', () => {
    saveGame({ players: ['Léa', 'Tom'], log: [...ALMOST_WON, { player: 0, target: 25 }], numbers: classicNumbers() });
    navigate('game');
    expect(app.querySelector('#victory .winner-name')?.textContent).toBe('Léa');
  });
});

describe('thème de Noël', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['2026-12-29T12:00', true],
    ['2026-06-15T12:00', false],
  ])('le %s, décor de la fenêtre : %s', (now, decorated) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) });
    onKillerVictory(showKillerVictory);
    saveKillerGame({
      players: ['Tom', 'Léa'],
      numbers: [8, 15],
      settings: { lives: 3, doublesOnly: false },
      log: [
        { kind: 'dart', segment: 8, multiplier: 1 },
        { kind: 'dart', segment: 15, multiplier: 3 },
      ],
    });
    navigate('game');
    const panel = app.querySelector('.victory-panel')!;
    expect(panel).not.toBeNull();
    for (const part of ['.victory > .noel-decor .garland', '.victory > .noel-decor .snow', '.victory-panel .noel-hat']) {
      expect(app.querySelector(part) !== null, part).toBe(decorated);
    }
    onKillerVictory(null);
  });
});

describe('nextNumbers', () => {
  it('Classique et Au choix : mêmes numéros', () => {
    const custom: GameNumbers = { mode: 'custom', includeBull: true, targets: [14, 9, 6, 5, 3, 2, 25] };
    expect(nextNumbers(custom)).toEqual(custom);
    expect(nextNumbers(classicNumbers())).toEqual(classicNumbers());
  });

  it('Aléatoire : nouveau tirage avec la même règle de Bull', () => {
    const drawn: GameNumbers = { mode: 'random', includeBull: false, targets: [19, 12, 8, 7, 5, 2, 1] };
    const next = nextNumbers(drawn, () => 0.5);
    expect(next.mode).toBe('random');
    expect(next.includeBull).toBe(false);
    expect(isValidTargets(next.targets)).toBe(true);
    expect(next.targets).not.toContain(25);
    expect(nextNumbers({ ...drawn, includeBull: true }).targets.at(-1)).toBe(25);
  });
});

describe('victoire 301 / 501', () => {
  const SETTINGS: X01Settings = { start: 60, doubleIn: false, doubleOut: false };

  beforeEach(() => {
    fakeCanvas();
    onX01Victory(showX01Victory);
  });
  afterEach(() => {
    onX01Victory(null);
    vi.restoreAllMocks();
  });

  /** Ouvre une partie Léa / Tom à 60 en sortie simple, que Léa gagne d'une volée de 60. */
  function winX01(): void {
    saveX01Game({ players: ['Léa', 'Tom'], settings: SETTINGS, log: [] });
    navigate('game');
    click('button.key[data-key="6"]');
    click('button.key[data-key="0"]');
    click('button.volley-submit');
  }

  function savedX01() {
    const saved = loadGame();
    if (saved.status !== 'ok' || saved.game.game !== 'x01') throw new Error('aucune partie X01 sauvegardée');
    return saved.game;
  }

  it('affiche le gagnant, les scores restants et les moyennes', () => {
    winX01();
    const overlay = app.querySelector('#victory');
    expect(overlay).not.toBeNull();
    expect(overlay!.querySelector('.winner-name')?.textContent).toBe('Léa');
    expect(overlay!.querySelector('h3')?.textContent).toBe('Scores restants');
    const lines = [...overlay!.querySelectorAll('li.final-score')].map((li) =>
      [...li.children].map((el) => el.textContent).join(' '),
    );
    expect(lines).toEqual(['Léa 0 60,0', 'Tom 60 –']);
    expect(overlay!.querySelector('li.final-score.winner')?.firstElementChild?.textContent).toBe('Léa');
  });

  it('indique le nombre de joueurs sur la fenêtre', () => {
    winX01();
    expect(app.querySelector('.victory-panel')!.classList).toContain('count-2');
  });

  it('en-tête « Reste » / « Moy. » au-dessus des lignes, aligné sur leurs colonnes', () => {
    winX01();
    const list = app.querySelector('#victory ul.final-scores')!;
    const head = list.firstElementChild!;
    expect(head.matches('li.final-score-head')).toBe(true);
    expect(head.classList.contains('final-score')).toBe(false);
    expect([...head.children].map((el) => el.textContent)).toEqual(['', fr.remainingShort, fr.averageShort]);
    expect(fr.remainingShort).toBe('Reste');
    expect(fr.averageShort).toBe('Moy.');
    expect(list.querySelectorAll('li.final-score')).toHaveLength(2);
  });

  it('Corriger retire la volée gagnante sans reposer de question', () => {
    winX01();
    click('#victory-undo');
    expect(app.querySelector('#victory')).toBeNull();
    expect(document.querySelector('.dialog')).toBeNull();
    expect(savedX01().log).toEqual([]);
    expect(app.querySelector('li.x01-player.active')?.getAttribute('data-player')).toBe('0');
  });

  it('saisie par fléchette : victoire affichée, Corriger retire la seule fléchette gagnante', () => {
    saveX01Preferences({ ...loadX01Preferences(), input: 'dart' });
    saveX01Game({ players: ['Léa', 'Tom'], settings: { start: 60, doubleIn: false, doubleOut: true }, log: [] });
    navigate('game');
    click('button.segment[data-segment="20"]');
    click('button.modifier[data-multiplier="2"]');
    click('button.segment[data-segment="20"]');
    const overlay = app.querySelector('#victory');
    expect(overlay).not.toBeNull();
    expect(overlay!.querySelector('.winner-name')?.textContent).toBe('Léa');
    click('#victory-undo');
    expect(app.querySelector('#victory')).toBeNull();
    expect(savedX01().log).toEqual([{ kind: 'dart', segment: 20, multiplier: 1 }]);
    expect(app.querySelector('li.x01-player.active')?.getAttribute('data-player')).toBe('0');
    expect(app.querySelector('li.x01-player[data-player="0"] .x01-darts')?.textContent).toBe('20 · – · –');
    expect(app.querySelector('li.x01-player[data-player="0"] .x01-projected')?.textContent).toBe('40');
    expect(app.querySelector<HTMLButtonElement>('button.segment[data-segment="20"]')!.disabled).toBe(false);
  });

  it('Rejouer garde les réglages et les joueurs', () => {
    winX01();
    click('#replay');
    expect(currentScreen()).toBe('game');
    expect(app.querySelector('#victory')).toBeNull();
    expect(savedX01()).toEqual({ v: 5, game: 'x01', players: ['Léa', 'Tom'], settings: SETTINGS, log: [] });
  });

  it('montre la meilleure volée, celle de la victoire comprise', () => {
    winX01();
    const facts = [...app.querySelectorAll('.highlights li')].map((li) => li.firstChild!.textContent);
    expect(facts).toEqual(['Meilleure volée']);
  });

  it('Rejouer avec ordre aléatoire tire un nouvel ordre', async () => {
    vi.useFakeTimers();
    try {
      saveRandomOrder(true);
      winX01();
      // random() = 0 : Fisher-Yates sur 2 joueurs → [1, 0] → Tom, Léa.
      vi.spyOn(Math, 'random').mockReturnValue(0);
      click('#replay');
      expect(app.querySelector('.order-reveal h2')?.textContent).toBe('Tirage au sort…');
      await vi.runAllTimersAsync();
      expect(currentScreen()).toBe('game');
      expect(app.querySelector('#victory')).toBeNull();
      expect(savedX01()).toEqual({ v: 5, game: 'x01', players: ['Tom', 'Léa'], settings: SETTINGS, log: [] });
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});

describe('victoire Killer', () => {
  const PLAYERS = ['Tom', 'Léa', 'Max', 'Zoé'];
  const NUMBERS = [8, 15, 3, 20];
  const SETTINGS: KillerSettings = { lives: 3, doublesOnly: false };
  /** Durée du mélange de l'ordre, pause finale comprise, arrondie au-dessus (ms). */
  const SHUFFLE_MS = 2600;
  const END: KillerEntry = { kind: 'end' };
  const triple = (segment: number): KillerEntry => ({ kind: 'dart', segment, multiplier: 3 });
  /** Léa devient Killer, élimine Max puis Tom ; Zoé passe, et Léa n'a plus qu'à éliminer Zoé. */
  const ALMOST: KillerEntry[] = [END, triple(15), triple(3), triple(8), END];

  beforeEach(() => {
    vi.useFakeTimers();
    fakeCanvas();
    installCloseWatcher();
    onKillerVictory(showKillerVictory);
  });
  afterEach(() => {
    onKillerVictory(null);
    onPublish(null);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Ouvre la partie et fait gagner Léa par une dernière touche à l'écran. */
  function winKiller(): void {
    saveKillerGame({ players: PLAYERS, numbers: NUMBERS, settings: SETTINGS, log: ALMOST });
    navigate('game');
    click('.killer-row[data-player="3"] button[data-multiplier="3"]');
  }

  function savedKiller() {
    const saved = loadGame();
    if (saved.status !== 'ok' || saved.game.game !== 'killer') throw new Error('aucune partie de Killer sauvegardée');
    return saved.game;
  }

  /** Lignes « nom → numéro » de l'annonce affichée. */
  function announced(): (string | null)[] {
    return [...app.querySelectorAll('.numbers-reveal li')].map((li) => li.textContent);
  }

  it('affiche le gagnant puis le classement, du dernier au premier éliminé', () => {
    winKiller();
    const overlay = app.querySelector('#victory')!;
    expect(overlay.querySelector('.winner-name')?.textContent).toBe('Léa');
    expect(overlay.querySelector('h3')?.textContent).toBe('Classement');
    const lines = [...overlay.querySelectorAll('.final-scores > li')].map((li) =>
      [...li.children].map((el) => el.textContent).join(' '),
    );
    expect(lines).toEqual(['Léa 1er', 'Zoé 2e', 'Tom 3e', 'Max 4e']);
    const winners = [...overlay.querySelectorAll('.final-score.winner')];
    expect(winners.map((li) => li.firstElementChild?.textContent)).toEqual(['Léa']);
    expect(overlay.querySelector('.victory-panel')!.classList).toContain('count-4');
    expect(overlay.querySelector('#confetti')).not.toBeNull();
  });

  it('se réaffiche sans confettis à la reprise d’une partie gagnée', () => {
    winKiller();
    navigate('game');
    expect(app.querySelector('#victory .winner-name')?.textContent).toBe('Léa');
    expect(app.querySelector('#confetti')).toBeNull();
  });

  it('« Corriger » rouvre la partie, « Rétablir » rouvre la victoire', () => {
    winKiller();
    const won = savedKiller();
    click('#victory-undo');
    expect(app.querySelector('#victory')).toBeNull();
    expect(savedKiller().log).toEqual(won.log.slice(0, -1));
    const hit = app.querySelector<HTMLButtonElement>('.killer-row[data-player="3"] button[data-multiplier="3"]')!;
    expect(hit.disabled).toBe(false);
    click('#redo');
    expect(app.querySelectorAll('#victory')).toHaveLength(1);
    expect(savedKiller()).toEqual(won);
  });

  it('« Rejouer » annonce de nouveaux numéros puis relance avec les mêmes joueurs et réglages', async () => {
    winKiller();
    const won = savedKiller();
    const sent: (NumbersMessage | string)[] = [];
    onPublish((message) => sent.push(message.t === 'numbers' ? message : message.t));
    // random() = 0 : Fisher-Yates sur 1 à 20 commence par 2, 3, 4, 5.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    click('#replay');
    expect(announced()).toEqual(['Tom → 2', 'Léa → 3', 'Max → 4', 'Zoé → 5']);
    expect(sent).toEqual([{ t: 'numbers', players: PLAYERS, numbers: [2, 3, 4, 5], settings: SETTINGS }]);
    await vi.advanceTimersByTimeAsync(NUMBERS_MS - 1);
    expect(savedKiller()).toEqual(won);
    await vi.advanceTimersByTimeAsync(1);
    expect(currentScreen()).toBe('game');
    expect(app.querySelector('#victory, .order-reveal')).toBeNull();
    expect(savedKiller()).toEqual({ ...won, numbers: [2, 3, 4, 5], log: [] });
    expect(sent.slice(1)).toEqual(['state']);
  });

  it('« Rejouer » avec l’ordre aléatoire annonce l’ordre, puis les numéros dans cet ordre', async () => {
    saveRandomOrder(true);
    winKiller();
    const sent: string[] = [];
    onPublish((message) => sent.push(message.t === 'draw' ? message.phase : message.t));
    // random() = 0 : Fisher-Yates sur 4 joueurs → [1, 2, 3, 0].
    vi.spyOn(Math, 'random').mockReturnValue(0);
    click('#replay');
    await vi.advanceTimersByTimeAsync(SHUFFLE_MS);
    expect(app.querySelector('#order-reveal-title')?.textContent).toBe('Ordre de jeu');
    expect(announced()).toEqual([]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(app.querySelectorAll('.order-reveal')).toHaveLength(1);
    expect(announced()).toEqual(['Léa → 2', 'Max → 3', 'Zoé → 4', 'Tom → 5']);
    await vi.advanceTimersByTimeAsync(NUMBERS_MS);
    expect(currentScreen()).toBe('game');
    expect(savedKiller()).toMatchObject({ players: ['Léa', 'Max', 'Zoé', 'Tom'], numbers: [2, 3, 4, 5], log: [] });
    expect(sent).toEqual(['shuffle', 'reveal', 'numbers', 'state']);
  });

  it.each([
    ['sans ordre aléatoire', false, ['numbers', 'state']],
    ['avec l’ordre aléatoire', true, ['shuffle', 'reveal', 'numbers', 'state']],
  ])('un double toucher sur « Rejouer » ne lance qu’une partie, %s', async (_, random, expected) => {
    saveRandomOrder(random);
    winKiller();
    const sent: string[] = [];
    onPublish((message) => sent.push(message.t === 'draw' ? message.phase : message.t));
    const replay = app.querySelector<HTMLButtonElement>('#replay')!;
    replay.click();
    replay.click();
    await vi.advanceTimersByTimeAsync(200);
    replay.click();
    await vi.runAllTimersAsync();
    expect(sent).toEqual(expected);
    expect(currentScreen()).toBe('game');
    expect(savedKiller().log).toEqual([]);
  });

  it.each([
    ['le mélange', true, 1000],
    ['l’annonce de l’ordre', true, SHUFFLE_MS + 1000],
    ['l’annonce des numéros', true, SHUFFLE_MS + 3000 + 1000],
    ['l’annonce des numéros, sans ordre aléatoire', false, 1000],
  ])('« Rejouer », Retour pendant %s : accueil, partie gagnée gardée', async (_, random, ms) => {
    saveRandomOrder(random);
    winKiller();
    const won = savedKiller();
    click('#replay');
    await vi.advanceTimersByTimeAsync(ms);
    pressBack();
    expect(currentScreen()).toBe('home');
    await vi.runAllTimersAsync();
    expect(currentScreen()).toBe('home');
    expect(savedKiller()).toEqual(won);
    // La partie reprise rouvre la victoire, d'où l'on peut rejouer.
    navigate('game');
    click('#replay');
    await vi.runAllTimersAsync();
    expect(savedKiller().log).toEqual([]);
  });

  it('pendant l’annonce, la fenêtre est inerte et l’annonce reste touchable', async () => {
    winKiller();
    click('#replay');
    const reveal = app.querySelector<HTMLElement>('.order-reveal')!;
    expect(app.querySelector('#replay')!.closest('[inert]')).not.toBeNull();
    expect(reveal.closest('[inert]')).toBeNull();
    await vi.advanceTimersByTimeAsync(300);
    reveal.click();
    await flush();
    expect(savedKiller().log).toEqual([]);
  });

  it('le verrou d’écran est relâché à la victoire et repris par la partie relancée', async () => {
    const releases = fakeWakeLock();
    winKiller();
    await flush();
    const before = releases.length;
    expect(releases.every((release) => release.mock.calls.length > 0)).toBe(true);
    click('#replay');
    await vi.advanceTimersByTimeAsync(NUMBERS_MS);
    await flush();
    expect(releases).toHaveLength(before + 1);
    expect(releases.at(-1)).not.toHaveBeenCalled();
  });

  it('« Nouvelle partie » efface la sauvegarde et ouvre la préparation', () => {
    winKiller();
    click('#new-game');
    expect(loadGame().status).toBe('none');
    expect(currentScreen()).toBe('setup');
  });
});
