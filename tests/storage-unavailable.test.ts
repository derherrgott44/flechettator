import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../src/cricket/numbers';
import { forgetPlayer, loadGame, loadNoel, loadRecentPlayers, rememberPlayers, saveNoel } from '../src/storage';
import { currentScreen, navigate } from '../src/ui/router';
import { startGame } from '../src/ui/setup';

// Fichier à part : la copie en mémoire de `storage.ts` survit d'un test à
// l'autre et ne doit pas fausser les autres tests de stockage.

let app: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Fait échouer une méthode de `localStorage` avec l'exception DOM donnée. */
function failing(method: 'getItem' | 'setItem' | 'removeItem', name: string): void {
  vi.spyOn(Storage.prototype, method).mockImplementation(() => {
    throw new DOMException('refusé', name);
  });
}

function cell(player: number, target: number): HTMLButtonElement {
  const el = app.querySelector<HTMLButtonElement>(
    `button.cell[data-player="${player}"][data-target="${target}"]`,
  );
  if (!el) throw new Error(`case introuvable : J${player} ${target}`);
  return el;
}

describe('stockage inaccessible (SecurityError)', () => {
  beforeEach(() => {
    failing('getItem', 'SecurityError');
    failing('setItem', 'SecurityError');
    failing('removeItem', 'SecurityError');
  });

  it('affiche l’accueil sans partie à reprendre', () => {
    expect(loadGame()).toEqual({ status: 'none' });
    expect(loadRecentPlayers()).toEqual([]);
    navigate('home');
    expect(app.querySelector('.new-game')).not.toBeNull();
    expect(app.querySelector('.resume-game')).toBeNull();
  });

  it('lance la partie et affiche les marques pendant la session', () => {
    startGame(['Léa', 'Tom'], classicNumbers());
    expect(currentScreen()).toBe('game');
    cell(0, 20).click();
    expect(cell(0, 20).textContent).toBe('/');
    // La partie reste reprenable tant que la page est ouverte.
    navigate('game');
    expect(cell(0, 20).textContent).toBe('/');
  });

  it('oublie un joueur récent sans erreur, le temps de la session', () => {
    rememberPlayers(['Zoé', 'Max']);
    expect(() => forgetPlayer('zoé')).not.toThrow();
    expect(loadRecentPlayers()).not.toContain('Zoé');
    expect(loadRecentPlayers()).toContain('Max');
  });

  it('thème de Noël : actif, puis coupé le temps de la session', () => {
    expect(loadNoel()).toBe(true);
    saveNoel(false);
    expect(loadNoel()).toBe(false);
  });
});

describe('stockage plein (QuotaExceededError)', () => {
  it('lance la partie et affiche les marques malgré l’échec des écritures', () => {
    failing('setItem', 'QuotaExceededError');
    startGame(['Léa', 'Tom'], classicNumbers());
    expect(currentScreen()).toBe('game');
    cell(1, 19).click();
    expect(cell(1, 19).textContent).toBe('/');
  });
});
