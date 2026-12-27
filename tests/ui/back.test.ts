import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import type { Mark, Target } from '../../src/cricket/types';
import { releaseScreen } from '../../src/platform';
import { loadGame, loadX01Preferences, saveGame, saveX01Game, saveX01Preferences } from '../../src/storage';
import { clearBack, onBack } from '../../src/ui/back';
import { onVictory } from '../../src/ui/game';
import { currentScreen, navigate } from '../../src/ui/router';
import { showVictory, showX01Victory } from '../../src/ui/victory';
import { VOLLEY_MESSAGE_MS } from '../../src/ui/volley-message';
import { onX01Victory } from '../../src/ui/x01-game';
import { installCloseWatcher, pressBack, pressEscapeKey, watcherCount } from './fake-close-watcher';

beforeEach(() => {
  clearBack();
  installCloseWatcher();
});

afterEach(() => {
  expect(watcherCount().most).toBeLessThanOrEqual(1);
  clearBack();
  vi.unstubAllGlobals();
});

describe('pile des actions de Retour', () => {
  it('appelle la dernière action ajoutée, qui reste en place après un appui', () => {
    const calls: string[] = [];
    onBack(() => calls.push('a'));
    const removeB = onBack(() => calls.push('b'));
    pressBack();
    pressBack();
    expect(calls).toEqual(['b', 'b']);
    removeB();
    pressBack();
    expect(calls).toEqual(['b', 'b', 'a']);
  });

  it('retire une action au milieu de la pile, une seule fois', () => {
    const calls: string[] = [];
    const action = (): void => void calls.push('même');
    const removeA = onBack(() => calls.push('a'));
    const removeFirst = onBack(action);
    onBack(action);
    removeFirst();
    removeFirst();
    pressBack();
    expect(calls).toEqual(['même']);
    removeA();
    removeFirst();
    expect(pressBack()).toBe(true);
    expect(calls).toEqual(['même', 'même']);
  });

  it('un seul observateur, présent tant que la pile n’est pas vide', () => {
    expect(watcherCount().now).toBe(0);
    const removeA = onBack(() => {});
    const removeB = onBack(() => {});
    expect(watcherCount().now).toBe(1);
    for (let i = 0; i < 10; i++) expect(pressBack()).toBe(true);
    removeB();
    expect(watcherCount().now).toBe(1);
    removeA();
    expect(watcherCount().now).toBe(0);
    expect(pressBack()).toBe(false);
    onBack(() => {});
    clearBack();
    expect(watcherCount().now).toBe(0);
  });

  it('un retrait tardif ne touche pas aux actions de l’écran suivant', () => {
    const remove = onBack(() => {});
    clearBack();
    const next = vi.fn();
    onBack(next);
    remove();
    pressBack();
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('action qui change d’écran, en ajoute une ou se retire pendant l’appel', () => {
    const next = vi.fn();
    onBack(() => {
      clearBack();
      onBack(next);
    });
    pressBack();
    expect(next).not.toHaveBeenCalled();
    pressBack();
    expect(next).toHaveBeenCalledTimes(1);

    const over = vi.fn(() => remove());
    let remove = (): void => {};
    onBack(() => (remove = onBack(over)));
    pressBack();
    pressBack();
    expect(over).toHaveBeenCalledTimes(1);
    pressBack();
    pressBack();
    expect(over).toHaveBeenCalledTimes(2);

    const last = onBack(() => {
      last();
      clearBack();
    });
    pressBack();
    expect(watcherCount().now).toBe(0);
  });

  it('sans CloseWatcher : aucune erreur', () => {
    vi.unstubAllGlobals();
    const remove = onBack(() => {});
    expect(() => remove()).not.toThrow();
    onBack(() => {});
    expect(() => clearBack()).not.toThrow();
  });
});

const ALMOST_WON: Mark[] = ([20, 19, 18, 17, 16, 15, 25] as Target[])
  .flatMap((target) => [0, 1, 2].map(() => ({ player: 0, target })))
  .slice(0, -1);

function click(selector: string): void {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`introuvable : ${selector}`);
  el.click();
}

function volley(digits: string): void {
  for (const d of digits) click(`button.key[data-key="${d}"]`);
  click('button.volley-submit');
}

const quitOpen = (): boolean => document.querySelector('#keep-playing') !== null;

/** Chaque jeu : une partie presque gagnée, déjà commencée, et la saisie qui la gagne. */
const GAMES = [
  {
    game: 'Cricket',
    start(): void {
      saveGame({ players: ['Léa', 'Tom'], log: ALMOST_WON, numbers: classicNumbers() });
      navigate('game');
    },
    win: () => click('button.cell[data-player="0"][data-target="25"]'),
  },
  {
    game: '301',
    start(): void {
      saveX01Preferences({ ...loadX01Preferences(), input: 'volley' });
      saveX01Game({
        players: ['Léa', 'Tom'],
        settings: { start: 301, doubleIn: false, doubleOut: false },
        log: [180, 0, 61, 0].map((total) => ({ kind: 'volley' as const, total })),
      });
      navigate('game');
    },
    win: () => volley('60'),
  },
];

/** Les mêmes règles valent pour le Retour d'Android et pour Échap sur ordinateur. */
const KEYS = [
  { key: 'Retour', press: (): void => void pressBack() },
  { key: 'Échap', press: pressEscapeKey },
];

describe.each(GAMES.flatMap((game) => KEYS.map((key) => ({ ...game, ...key }))))(
  '$key au $game',
  ({ start, win, press }) => {
    beforeEach(() => {
      vi.useFakeTimers();
      localStorage.clear();
      document.body.innerHTML = '<main id="app"></main>';
      const ctx = new Proxy({}, { get: () => () => {} });
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
      onVictory(showVictory);
      onX01Victory(showX01Victory);
      start();
    });

    afterEach(() => {
      // Une fenêtre laissée ouverte garderait son écoute d'Échap pour le test suivant.
      if (document.querySelector('.dialog')) pressEscapeKey();
      navigate('home');
      onVictory(null);
      onX01Victory(null);
      releaseScreen();
      vi.useRealTimers();
      vi.restoreAllMocks();
      document.body.replaceChildren();
    });

    it('dix appuis de suite ouvrent et ferment « Quitter », sans quitter la partie', () => {
      for (let i = 1; i <= 10; i++) {
        press();
        expect(quitOpen()).toBe(i % 2 === 1);
        expect(document.querySelectorAll('.dialog').length).toBe(i % 2);
        expect(watcherCount().now).toBe(1);
        expect(currentScreen()).toBe('game');
      }
    });

    it('« Quitter » fermé par un bouton ou le fond : l’appui suivant le rouvre', () => {
      press();
      click('#keep-playing');
      expect(quitOpen()).toBe(false);
      press();
      expect(quitOpen()).toBe(true);
      const backdrop = document.querySelector<HTMLElement>('.dialog')!;
      backdrop.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      backdrop.click();
      expect(quitOpen()).toBe(false);
      press();
      expect(quitOpen()).toBe(true);
    });

    it('quitter par la fenêtre : plus rien n’est intercepté sur l’accueil', () => {
      press();
      click('#quit-for-later');
      expect(currentScreen()).toBe('home');
      expect(pressBack()).toBe(false);
    });

    it('victoire : revient à l’accueil, partie gardée', () => {
      win();
      const saved = loadGame();
      expect(document.querySelector('#victory')).not.toBeNull();
      press();
      expect(currentScreen()).toBe('home');
      expect(document.querySelector('.dialog')).toBeNull();
      expect(loadGame()).toEqual(saved);
      expect(pressBack()).toBe(false);
      // Reprise d'une partie gagnée : même règle, « Corriger » reste possible.
      click('.resume-game');
      press();
      expect(currentScreen()).toBe('home');
    });

    it('« Corriger » depuis la victoire : Retour ouvre de nouveau « Quitter »', () => {
      win();
      click('#victory-undo');
      press();
      expect(currentScreen()).toBe('game');
      expect(quitOpen()).toBe(true);
      press();
      click('#redo');
      press();
      expect(currentScreen()).toBe('home');
    });
  },
);

describe('Retour sur les autres écrans', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<main id="app"></main>';
  });

  afterEach(() => {
    if (document.querySelector('.dialog')) pressEscapeKey();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('accueil : rien n’est intercepté, sauf fenêtre du code ouverte', () => {
    navigate('home');
    expect(watcherCount().now).toBe(0);
    click('.tv-link');
    expect(pressBack()).toBe(true);
    expect(document.querySelector('.dialog')).toBeNull();
    expect(pressBack()).toBe(false);
  });

  it('partie absente : l’accueil affiché à la place n’intercepte rien', () => {
    navigate('game');
    expect(document.querySelector('.home')).not.toBeNull();
    expect(pressBack()).toBe(false);
  });

  it('message de fin de volée : fermé seul, puis « Quitter »', () => {
    vi.useFakeTimers();
    GAMES[1].start();
    volley('1');
    expect(document.querySelector('.volley-message')).not.toBeNull();
    pressBack();
    expect(document.querySelector('.volley-message')).toBeNull();
    expect(quitOpen()).toBe(false);
    pressBack();
    expect(quitOpen()).toBe(true);
  });

  it('message fermé par le délai : l’appui suivant ouvre « Quitter »', () => {
    vi.useFakeTimers();
    GAMES[1].start();
    volley('1');
    vi.advanceTimersByTime(VOLLEY_MESSAGE_MS);
    expect(watcherCount().now).toBe(1);
    pressBack();
    expect(quitOpen()).toBe(true);
  });

  it('« Fini sur un double ? » : fermé sans rien enregistrer, le total reste tapé', () => {
    saveX01Preferences({ ...loadX01Preferences(), input: 'volley' });
    saveX01Game({ players: ['Léa'], settings: { start: 40, doubleIn: false, doubleOut: true }, log: [] });
    navigate('game');
    volley('40');
    expect(document.querySelector('#double-finish-yes')).not.toBeNull();
    pressBack();
    expect(document.querySelector('.dialog')).toBeNull();
    expect(document.querySelector('.volley-display')?.textContent).toBe('40');
    expect(loadGame()).toMatchObject({ status: 'ok', game: { log: [] } });
  });
});
