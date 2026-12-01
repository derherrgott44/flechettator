import { beforeEach, describe, expect, it } from 'vitest';
import type { Mark } from '../src/cricket/types';
import {
  clearGame,
  forgetPlayer,
  loadGame,
  loadRandomOrder,
  loadRecentPlayers,
  rememberPlayers,
  saveRandomOrder,
  saveGame,
} from '../src/storage';

beforeEach(() => {
  localStorage.clear();
});

describe('sauvegarde de la partie', () => {
  it('relit la partie enregistrée avec la version du schéma', () => {
    const players = ['Léa', 'Tom'];
    const log: Mark[] = [
      { player: 0, target: 20 },
      { player: 1, target: 25 },
    ];
    saveGame({ players, log });
    expect(loadGame()).toEqual({ status: 'ok', game: { v: 1, players, log } });
  });

  it('renvoie none quand rien n’est stocké', () => {
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('renvoie none quand le JSON est invalide', () => {
    localStorage.setItem('flechettator.game', '{');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('renvoie none quand la structure est invalide', () => {
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: 'Léa', log: [] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: [1, 2], log: [] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: ['Léa'] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem('flechettator.game', 'null');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('renvoie none quand le nombre de joueurs n’est pas entre 1 et 4', () => {
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: [], log: [] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 1, players: ['A', 'B', 'C', 'D', 'E'], log: [] }),
    );
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('écarte les entrées du journal qui ne sont pas des objets', () => {
    const mark = { player: 0, target: 20 };
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 1, players: ['Léa'], log: [null, 3, mark, 'x', true, mark] }),
    );
    expect(loadGame()).toEqual({ status: 'ok', game: { v: 1, players: ['Léa'], log: [mark, mark] } });
  });

  it('signale une version incompatible puis efface la sauvegarde', () => {
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 99, players: ['Léa'], log: [] }));
    expect(loadGame()).toEqual({ status: 'incompatible' });
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('clearGame efface la sauvegarde', () => {
    saveGame({ players: ['Léa'], log: [] });
    clearGame();
    expect(loadGame()).toEqual({ status: 'none' });
  });
});

describe('joueurs récents', () => {
  it('renvoie une liste vide quand rien n’est stocké ou que la valeur est invalide', () => {
    expect(loadRecentPlayers()).toEqual([]);
    localStorage.setItem('flechettator.recentPlayers', '{');
    expect(loadRecentPlayers()).toEqual([]);
    localStorage.setItem('flechettator.recentPlayers', JSON.stringify({ a: 1 }));
    expect(loadRecentPlayers()).toEqual([]);
  });

  it('place les derniers noms en tête, sans doublon quelle que soit la casse', () => {
    rememberPlayers(['Léa', 'Tom']);
    rememberPlayers(['tom', 'Max']);
    expect(loadRecentPlayers()).toEqual(['tom', 'Max', 'Léa']);
  });

  it('conserve au plus 10 noms', () => {
    rememberPlayers(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']);
    expect(loadRecentPlayers()).toHaveLength(10);
  });

  it('oublie un joueur quelle que soit la casse, sans toucher aux autres ni à la partie', () => {
    rememberPlayers(['Léa', 'Tom', 'Max']);
    saveGame({ players: ['Tom', 'Léa'], log: [{ player: 0, target: 20 }] });
    forgetPlayer('tom');
    expect(loadRecentPlayers()).toEqual(['Léa', 'Max']);
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 1, players: ['Tom', 'Léa'], log: [{ player: 0, target: 20 }] },
    });
  });

  it('ne fait rien quand le joueur à oublier est inconnu ou la liste vide', () => {
    forgetPlayer('Léa');
    expect(loadRecentPlayers()).toEqual([]);
    rememberPlayers(['Léa']);
    forgetPlayer('Zoé');
    expect(loadRecentPlayers()).toEqual(['Léa']);
  });
});

describe('ordre aléatoire', () => {
  it('est désactivé par défaut ou si la valeur stockée est invalide', () => {
    expect(loadRandomOrder()).toBe(false);
    localStorage.setItem('flechettator.randomOrder', '"oui"');
    expect(loadRandomOrder()).toBe(false);
  });

  it('mémorise le choix', () => {
    saveRandomOrder(true);
    expect(loadRandomOrder()).toBe(true);
    saveRandomOrder(false);
    expect(loadRandomOrder()).toBe(false);
  });
});
