import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASSIC_TARGETS, classicNumbers } from '../../src/cricket/numbers';
import type { GameState, Mark } from '../../src/cricket/types';
import { loadGame, saveGame, saveKillerGame, saveNumbersSettings, saveX01Game } from '../../src/storage';
import { fr } from '../../src/i18n/fr';
import { onVictory, symbolFor } from '../../src/ui/game';
import { currentScreen, navigate } from '../../src/ui/router';

let app: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
});

afterEach(() => {
  onVictory(null);
  vi.restoreAllMocks();
});

/** Sauvegarde une partie à 2 joueurs puis affiche l'écran de partie. */
function startTwoPlayers(): void {
  saveGame({ players: ['Léa', 'Tom'], log: [], numbers: classicNumbers() });
  navigate('game');
}

function cell(player: number, target: number): HTMLButtonElement {
  const el = app.querySelector<HTMLButtonElement>(
    `button[data-player="${player}"][data-target="${target}"]`,
  );
  if (!el) throw new Error(`case introuvable : J${player} ${target}`);
  return el;
}

function tap(player: number, target: number, times = 1): void {
  for (let i = 0; i < times; i++) cell(player, target).click();
}

function savedLog() {
  const saved = loadGame();
  if (saved.status !== 'ok') throw new Error('aucune partie sauvegardée');
  return saved.game.log;
}

describe('symbolFor', () => {
  it('donne le symbole de chaque nombre de marques', () => {
    expect([0, 1, 2, 3, 4].map(symbolFor)).toEqual(['', '/', '✕', '⊗', '⊗']);
  });
});

describe('écran de partie', () => {
  it("l'écran game ouvre X01 pour une sauvegarde X01", () => {
    const X = { start: 501, doubleIn: false, doubleOut: true, input: 'volley' as const };
    saveX01Game({ players: ['Léa', 'Tom'], settings: X, log: [] });
    navigate('game');
    expect(app.querySelector('.x01')).not.toBeNull();
    expect(app.querySelector('table.board')).toBeNull();
  });

  // Tâche 7 : à remplacer par l'ouverture de l'écran du Killer.
  it('partie de Killer sauvegardée : retour à l’accueil, sauvegarde conservée', () => {
    saveKillerGame({ players: ['Léa', 'Tom'], numbers: [8, 15], settings: { lives: 5, doublesOnly: false }, log: [] });
    navigate('game');
    expect(currentScreen()).toBe('home');
    expect(app.querySelector('.home')).not.toBeNull();
    expect(loadGame().status).toBe('ok');
  });

  it('affiche une colonne par joueur et une ligne par numéro', () => {
    startTwoPlayers();
    expect(app.querySelectorAll('button[data-player][data-target]')).toHaveLength(14);
    expect(app.querySelector('thead')?.textContent).toContain('Léa');
    expect(app.querySelector('thead')?.textContent).toContain('Tom');
  });

  it('ajoute une marque à chaque toucher et la sauvegarde', () => {
    startTwoPlayers();
    tap(0, 20, 2);
    expect(savedLog()).toEqual([
      { player: 0, target: 20 },
      { player: 0, target: 20 },
    ]);
    expect(cell(0, 20).textContent).toBe('✕');
  });

  it('indique le symbole affiché pour ajuster sa taille', () => {
    startTwoPlayers();
    expect(cell(0, 20).dataset.symbol).toBe('none');
    tap(0, 20, 1);
    expect(cell(0, 20).dataset.symbol).toBe('slash');
    tap(0, 20, 1);
    expect(cell(0, 20).dataset.symbol).toBe('cross');
    tap(0, 20, 2);
    expect(cell(0, 20).dataset.symbol).toBe('closed');
  });

  it('fait clignoter la case touchée et vibre', () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
    startTwoPlayers();
    tap(0, 19);
    expect(cell(0, 19).className).toMatch(/flash/);
    expect(vibrate).toHaveBeenCalledTimes(1);
    delete (navigator as { vibrate?: unknown }).vibrate;
  });

  it('grise un numéro mort et ignore les touchers sur ses cases', () => {
    startTwoPlayers();
    tap(0, 20, 3);
    tap(1, 20, 3);
    expect(app.querySelector('tr[data-target="20"]')?.classList.contains('dead')).toBe(true);
    tap(0, 20);
    expect(savedLog()).toHaveLength(6);
  });

  it('compte les points au-delà de la 3ᵉ marque', () => {
    startTwoPlayers();
    tap(0, 20, 4);
    expect(app.querySelector('.score[data-player="0"]')?.textContent).toBe('20');
    expect(app.querySelector('.score[data-player="1"]')?.textContent).toBe('0');
    expect(cell(0, 20).textContent).toBe('⊗');
  });

  it('annule la dernière marque', () => {
    startTwoPlayers();
    tap(0, 20);
    tap(1, 25);
    app.querySelector<HTMLButtonElement>('#undo')!.click();
    expect(savedLog()).toEqual([{ player: 0, target: 20 }]);
    expect(cell(1, 25).textContent).toBe('');
  });

  it('ne fait rien quand on annule une partie vierge', () => {
    startTwoPlayers();
    expect(() => app.querySelector<HTMLButtonElement>('#undo')!.click()).not.toThrow();
    expect(savedLog()).toEqual([]);
  });

  it('réaffiche les marques sauvegardées au rechargement', () => {
    startTwoPlayers();
    tap(0, 20, 2);
    tap(1, 15);
    navigate('game');
    expect(cell(0, 20).textContent).toBe('✕');
    expect(cell(1, 15).textContent).toBe('/');
    expect(cell(1, 20).textContent).toBe('');
  });

  it('revient à l’accueil sans partie sauvegardée', () => {
    navigate('game');
    expect(currentScreen()).toBe('home');
  });

  it('libelle « Corriger » le bouton qui retire la dernière marque', () => {
    startTwoPlayers();
    expect(app.querySelector('#undo')?.textContent).toBe('Corriger');
  });

  describe('« Corriger » et « Rétablir » (évolution V1.2)', () => {
    function redo(): HTMLButtonElement {
      return app.querySelector<HTMLButtonElement>('#redo')!;
    }

    function undo(): void {
      app.querySelector<HTMLButtonElement>('#undo')!.click();
    }

    afterEach(() => {
      delete (navigator as { vibrate?: unknown }).vibrate;
    });

    function mockVibrate() {
      const vibrate = vi.fn();
      Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
      return vibrate;
    }

    it('« Corriger » vibre et fait clignoter la case de la marque retirée', () => {
      const vibrate = mockVibrate();
      startTwoPlayers();
      tap(1, 25);
      tap(0, 20);
      vibrate.mockClear();
      undo();
      expect(vibrate).toHaveBeenCalledTimes(1);
      expect(cell(0, 20).classList.contains('flash-b')).toBe(true);
      undo();
      expect(vibrate).toHaveBeenCalledTimes(2);
      expect(cell(1, 25).classList.contains('flash-b')).toBe(true);
    });

    it('« Corriger » sur un journal vide ne vibre ni ne clignote', () => {
      const vibrate = mockVibrate();
      startTwoPlayers();
      undo();
      expect(vibrate).not.toHaveBeenCalled();
      expect(app.querySelector('.flash-a, .flash-b')).toBeNull();
      expect(redo().disabled).toBe(true);
    });

    it('« Corriger » est désactivé tant qu’il n’y a aucune marque à retirer', () => {
      startTwoPlayers();
      const correct = app.querySelector<HTMLButtonElement>('#undo')!;
      expect(correct.disabled).toBe(true);
      tap(0, 20);
      expect(correct.disabled).toBe(false);
      undo();
      expect(correct.disabled).toBe(true);
      redo().click();
      expect(correct.disabled).toBe(false);
    });

    it('« Rétablir » est placé entre « Corriger » et « Quitter », désactivé au départ', () => {
      startTwoPlayers();
      const ids = [...app.querySelectorAll('.game-actions button')].map((b) => b.id);
      expect(ids).toEqual(['undo', 'redo', 'quit']);
      expect(redo().textContent).toBe('Rétablir');
      expect(redo().disabled).toBe(true);
    });

    it('corriger deux fois puis rétablir deux fois restaure le journal dans l’ordre', () => {
      startTwoPlayers();
      tap(0, 20);
      tap(1, 19);
      tap(0, 25);
      undo();
      undo();
      expect(savedLog()).toEqual([{ player: 0, target: 20 }]);
      expect(redo().disabled).toBe(false);
      redo().click();
      expect(savedLog()).toEqual([
        { player: 0, target: 20 },
        { player: 1, target: 19 },
      ]);
      expect(cell(1, 19).textContent).toBe('/');
      expect(redo().disabled).toBe(false);
      redo().click();
      expect(savedLog()).toEqual([
        { player: 0, target: 20 },
        { player: 1, target: 19 },
        { player: 0, target: 25 },
      ]);
      expect(cell(0, 25).textContent).toBe('/');
      expect(redo().disabled).toBe(true);
    });

    it('« Rétablir » vibre et fait clignoter la case rétablie', () => {
      const vibrate = mockVibrate();
      startTwoPlayers();
      tap(1, 18);
      tap(0, 20);
      undo();
      vibrate.mockClear();
      redo().click();
      expect(vibrate).toHaveBeenCalledTimes(1);
      expect(cell(0, 20).classList.contains('flash-a')).toBe(true);
    });

    it('une nouvelle marque vide la pile de rétablissement', () => {
      startTwoPlayers();
      tap(0, 20);
      tap(0, 19);
      undo();
      expect(redo().disabled).toBe(false);
      tap(1, 18);
      expect(redo().disabled).toBe(true);
      redo().click();
      expect(savedLog()).toEqual([
        { player: 0, target: 20 },
        { player: 1, target: 18 },
      ]);
    });

    it('la pile n’est pas sauvegardée : réafficher l’écran désactive « Rétablir »', () => {
      startTwoPlayers();
      tap(0, 20);
      undo();
      expect(redo().disabled).toBe(false);
      navigate('game');
      expect(redo().disabled).toBe(true);
      redo().click();
      expect(savedLog()).toEqual([]);
    });

    it('affiche un picto SVG décoratif devant « Corriger » et « Rétablir »', () => {
      startTwoPlayers();
      for (const id of ['#undo', '#redo']) {
        const svg = app.querySelector(`${id} svg`);
        expect(svg).not.toBeNull();
        expect(svg!.getAttribute('aria-hidden')).toBe('true');
        expect(app.querySelector(id)!.firstChild).toBe(svg);
      }
    });
  });

  describe('fenêtre « Quitter »', () => {
    function dialog(): HTMLElement | null {
      return document.querySelector<HTMLElement>('.dialog');
    }

    function dialogButtons(): HTMLButtonElement[] {
      return [...(dialog()?.querySelectorAll('button') ?? [])];
    }

    /** Ouvre la fenêtre « Quitter » d'une partie Léa/Tom où Léa a marqué un 20. */
    function openQuit(): void {
      startTwoPlayers();
      tap(0, 20);
      app.querySelector<HTMLButtonElement>('#quit')!.click();
    }

    it('s’ouvre au style de l’application, sans boîte native', () => {
      const confirm = vi.spyOn(window, 'confirm');
      openQuit();
      expect(confirm).not.toHaveBeenCalled();
      expect(dialog()?.getAttribute('role')).toBe('dialog');
      expect(dialog()?.textContent).toContain('Quitter la partie ?');
      expect(dialog()?.textContent).toContain(
        'Elle est sauvegardée : vous pourrez la reprendre depuis l’accueil.',
      );
      expect(dialogButtons().map((b) => b.textContent)).toEqual([
        'Continuer à jouer',
        'Quitter et reprendre plus tard',
        'Abandonner la partie',
      ]);
      expect(document.activeElement).toBe(dialogButtons()[0]);
      expect(dialogButtons()[2].classList.contains('danger')).toBe(true);
    });

    it('« Continuer à jouer » ferme la fenêtre et laisse la partie en l’état', () => {
      openQuit();
      dialogButtons()[0].click();
      expect(dialog()).toBeNull();
      expect(currentScreen()).toBe('game');
      expect(savedLog()).toEqual([{ player: 0, target: 20 }]);
    });

    it('Échap ou un toucher sur le fond valent « Continuer à jouer »', () => {
      openQuit();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(dialog()).toBeNull();
      app.querySelector<HTMLButtonElement>('#quit')!.click();
      dialog()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      dialog()!.click();
      expect(dialog()).toBeNull();
      expect(currentScreen()).toBe('game');
    });

    it('« Quitter et reprendre plus tard » revient à l’accueil en gardant la partie', () => {
      openQuit();
      dialogButtons()[1].click();
      expect(dialog()).toBeNull();
      expect(currentScreen()).toBe('home');
      expect(savedLog()).toEqual([{ player: 0, target: 20 }]);
      expect(app.querySelector('.resume-game')).not.toBeNull();
    });

    it('« Abandonner la partie » ignore un double-toucher trop rapide', () => {
      vi.useFakeTimers();
      try {
        openQuit();
        const abandon = dialogButtons()[2];
        abandon.click();
        vi.advanceTimersByTime(100);
        abandon.click();
        expect(currentScreen()).toBe('game');
        expect(savedLog()).toHaveLength(1);
        vi.advanceTimersByTime(300);
        abandon.click();
        expect(currentScreen()).toBe('home');
      } finally {
        vi.useRealTimers();
      }
    });

    it('« Abandonner la partie » demande un second toucher puis efface la partie', () => {
      vi.useFakeTimers();
      openQuit();
      const abandon = dialogButtons()[2];
      abandon.click();
      expect(abandon.textContent).toBe('Confirmer l’abandon ?');
      expect(currentScreen()).toBe('game');
      expect(savedLog()).toHaveLength(1);
      vi.advanceTimersByTime(400);
      abandon.click();
      vi.useRealTimers();
      expect(dialog()).toBeNull();
      expect(currentScreen()).toBe('home');
      expect(loadGame()).toEqual({ status: 'none' });
      expect(app.querySelector('.resume-game')).toBeNull();
    });

    it('repart de « Abandonner la partie » à chaque ouverture', () => {
      openQuit();
      dialogButtons()[2].click();
      dialogButtons()[0].click();
      app.querySelector<HTMLButtonElement>('#quit')!.click();
      expect(dialogButtons()[2].textContent).toBe('Abandonner la partie');
    });
  });

  it('prévient quand une marque donne la victoire et bloque ensuite la grille', () => {
    const winners: GameState[] = [];
    onVictory((state) => winners.push(state));
    saveGame({ players: ['Léa'], log: [], numbers: classicNumbers() });
    navigate('game');
    for (const t of [20, 19, 18, 17, 16, 15]) tap(0, t, 3);
    expect(winners).toHaveLength(0);
    tap(0, 25, 3);
    expect(winners).toHaveLength(1);
    expect(winners[0].winner).toBe(0);
    tap(0, 25);
    expect(savedLog()).toHaveLength(21);
  });

  it('prévient dès l’affichage quand la partie reprise est déjà gagnée', () => {
    const winners: GameState[] = [];
    onVictory((state) => winners.push(state));
    saveGame({ players: ['Léa'], log: wonLog(), numbers: classicNumbers() });
    navigate('game');
    expect(winners).toHaveLength(1);
    expect(winners[0].winner).toBe(0);
  });

  it('rend la grille jouable après l’annulation de la marque gagnante, sans prévenir à nouveau', () => {
    const winners: GameState[] = [];
    onVictory((state) => winners.push(state));
    saveGame({ players: ['Léa', 'Tom'], log: wonLog(), numbers: classicNumbers() });
    navigate('game');
    expect(winners).toHaveLength(1);
    app.querySelector<HTMLButtonElement>('#undo')!.click();
    expect(winners).toHaveLength(1);
    tap(1, 20);
    expect(savedLog()).toHaveLength(21);
    expect(savedLog().at(-1)).toEqual({ player: 1, target: 20 });
    expect(winners).toHaveLength(1);
  });
});

describe('variante Cut Throat (évolution V1.5)', () => {
  /** Partie Cut Throat Léa/Tom/Max sur les numéros classiques, affichée. */
  function startCutThroat(): void {
    saveGame({ players: ['Léa', 'Tom', 'Max'], log: [], numbers: classicNumbers(), variant: 'cutthroat' });
    navigate('game');
  }

  function shownScores(): string[] {
    return [...app.querySelectorAll('td.score')].map((td) => td.textContent ?? '');
  }

  function isFlashing(player: number): boolean {
    const td = app.querySelector(`td.score[data-player="${player}"]`)!;
    return td.classList.contains('flash-a') || td.classList.contains('flash-b');
  }

  it('affiche « Cut Throat · le plus bas gagne » en Cut Throat, rien en Standard', () => {
    startCutThroat();
    expect(app.querySelector('.variant-banner')?.textContent).toBe(fr.cutThroatBanner);
    expect(app.querySelector('.variant-banner')?.textContent).toBe('Cut Throat · le plus bas gagne');
    startTwoPlayers();
    expect(app.querySelector('.variant-banner')).toBeNull();
  });

  it('une marque en trop crédite les adversaires ouverts et fait clignoter leur score', () => {
    startCutThroat();
    tap(2, 20, 3);
    tap(0, 20, 4);
    expect(shownScores()).toEqual(['0', '20', '0']);
    expect(isFlashing(1)).toBe(true);
    expect(isFlashing(0)).toBe(false);
    expect(isFlashing(2)).toBe(false);
  });

  it('corriger fait clignoter les scores qui baissent', () => {
    startCutThroat();
    tap(2, 20, 3);
    tap(0, 20, 4);
    const before = app.querySelector('td.score[data-player="1"]')!.className;
    app.querySelector<HTMLButtonElement>('#undo')!.click();
    expect(shownScores()).toEqual(['0', '0', '0']);
    expect(isFlashing(1)).toBe(true);
    expect(app.querySelector('td.score[data-player="1"]')!.className).not.toBe(before);
    expect(isFlashing(0)).toBe(false);
  });

  it('les scores ne clignotent pas en Standard', () => {
    startTwoPlayers();
    tap(0, 20, 4);
    expect(app.querySelector('td.score[data-player="0"]')!.textContent).toBe('20');
    expect(isFlashing(0)).toBe(false);
  });

  it('la reprise garde la variante de la partie', () => {
    startCutThroat();
    tap(2, 20, 3);
    navigate('game');
    tap(0, 20, 4);
    expect(shownScores()).toEqual(['0', '20', '0']);
    const saved = loadGame();
    expect(saved.status === 'ok' && saved.game.game === 'cricket' && saved.game.variant).toBe('cutthroat');
  });
});

describe('numéros de la partie', () => {
  const custom = { mode: 'custom', includeBull: true, targets: [14, 9, 6, 5, 3, 2, 25] } as const;

  function rowLabels(): string[] {
    return [...app.querySelectorAll('tbody th')].map((th) => th.textContent ?? '');
  }

  it('affiche les cases de la partie, Bull en bas', () => {
    saveGame({ players: ['Léa', 'Tom'], log: [], numbers: { ...custom, targets: [...custom.targets] } });
    navigate('game');
    expect(rowLabels()).toEqual(['14', '9', '6', '5', '3', '2', 'B']);
    expect(app.querySelectorAll('button.cell')).toHaveLength(14);
  });

  it('reprend une partie avec ses propres numéros, quel que soit le réglage', () => {
    saveNumbersSettings({ mode: 'classic', custom: [...CLASSIC_TARGETS], includeBull: true });
    saveGame({
      players: ['Léa'],
      log: [],
      numbers: { mode: 'random', includeBull: false, targets: [19, 12, 8, 7, 5, 2, 1] },
    });
    navigate('game');
    expect(rowLabels()).toEqual(['19', '12', '8', '7', '5', '2', '1']);
  });

  it('une marque compte la valeur du numéro et garde les numéros dans la sauvegarde', () => {
    saveGame({ players: ['Léa', 'Tom'], log: [], numbers: { ...custom, targets: [...custom.targets] } });
    navigate('game');
    tap(0, 3, 5);
    expect(app.querySelector('td.score[data-player="0"]')!.textContent).toBe('6');
    const saved = loadGame();
    expect(saved.status === 'ok' && saved.game.game === 'cricket' && saved.game.numbers).toEqual(custom);
  });
});

/** Journal où J0 ferme tous les numéros (21 marques) : J0 gagne. */
function wonLog(): Mark[] {
  return CLASSIC_TARGETS.flatMap((target) => [0, 1, 2].map(() => ({ player: 0, target })));
}
