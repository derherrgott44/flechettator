import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TARGETS, type GameState, type Mark } from '../../src/cricket/types';
import { loadGame, saveGame } from '../../src/storage';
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
  saveGame({ players: ['Léa', 'Tom'], log: [] });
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

  it('quitte après confirmation en gardant la partie', () => {
    startTwoPlayers();
    tap(0, 20);
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    app.querySelector<HTMLButtonElement>('#quit')!.click();
    expect(currentScreen()).toBe('game');
    app.querySelector<HTMLButtonElement>('#quit')!.click();
    expect(currentScreen()).toBe('home');
    expect(savedLog()).toEqual([{ player: 0, target: 20 }]);
  });

  it('prévient quand une marque donne la victoire et bloque ensuite la grille', () => {
    const winners: GameState[] = [];
    onVictory((state) => winners.push(state));
    saveGame({ players: ['Léa'], log: [] });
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
    saveGame({ players: ['Léa'], log: wonLog() });
    navigate('game');
    expect(winners).toHaveLength(1);
    expect(winners[0].winner).toBe(0);
  });

  it('rend la grille jouable après l’annulation de la marque gagnante, sans prévenir à nouveau', () => {
    const winners: GameState[] = [];
    onVictory((state) => winners.push(state));
    saveGame({ players: ['Léa', 'Tom'], log: wonLog() });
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

/** Journal où J0 ferme tous les numéros (21 marques) : J0 gagne. */
function wonLog(): Mark[] {
  return TARGETS.flatMap((target) => [0, 1, 2].map(() => ({ player: 0, target })));
}
