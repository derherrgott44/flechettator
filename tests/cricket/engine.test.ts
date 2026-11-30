import { describe, expect, it } from 'vitest';
import { computeState, isDeadTarget, isMarkAllowed } from '../../src/cricket/engine';
import { TARGETS, type Mark, type Target } from '../../src/cricket/types';

/** Produit `n` entrées de journal pour `player` sur `target`. */
function marks(player: number, target: Target, n: number): Mark[] {
  return Array.from({ length: n }, () => ({ player, target }));
}

/** Ferme les 7 numéros pour `player`. */
function closeAll(player: number): Mark[] {
  return TARGETS.flatMap((t) => marks(player, t, 3));
}

describe('computeState', () => {
  it('journal vide à 2 joueurs : tout à zéro, pas de vainqueur', () => {
    const s = computeState(2, []);
    expect(s.players.map((p) => p.score)).toEqual([0, 0]);
    expect(s.winner).toBeNull();
    for (const p of s.players) {
      for (const t of TARGETS) expect(p.marks[t]).toBe(0);
    }
  });

  it('une 4e marque rapporte la valeur du numéro si un adversaire est ouvert', () => {
    const s = computeState(2, marks(0, 20, 4));
    expect(s.players[0].marks[20]).toBe(4);
    expect(s.players[0].score).toBe(20);
  });

  it('case inerte quand tous ont fermé : marque ignorée, numéro mort', () => {
    const s = computeState(2, [...marks(0, 20, 3), ...marks(1, 20, 3), ...marks(0, 20, 1)]);
    expect(s.players[0].marks[20]).toBe(3);
    expect(s.players[0].score).toBe(0);
    expect(isMarkAllowed(s, 0, 20)).toBe(false);
    expect(isDeadTarget(s, 20)).toBe(true);
  });

  it('Bull vaut 25 points par marque supplémentaire', () => {
    const s = computeState(2, marks(0, 25, 5));
    expect(s.players[0].score).toBe(50);
  });

  it('à 3 joueurs, il suffit d’un adversaire ouvert pour marquer', () => {
    const s = computeState(3, [...marks(0, 20, 3), ...marks(1, 20, 3), ...marks(0, 20, 1)]);
    expect(s.players[0].score).toBe(20);
    expect(isDeadTarget(s, 20)).toBe(false);
  });

  it('victoire quand les 7 numéros sont fermés à égalité de score', () => {
    const s = computeState(2, closeAll(0));
    expect(s.winner).toBe(0);
  });

  it('fermé mais mené : la partie continue jusqu’à repasser devant', () => {
    let log: Mark[] = [...marks(1, 20, 4), ...closeAll(0)];
    let s = computeState(2, log);
    expect(s.players[1].score).toBe(20);
    expect(s.winner).toBeNull();

    log = [...log, ...marks(0, 20, 1)];
    s = computeState(2, log);
    expect(s.players[0].score).toBe(0);
    expect(s.winner).toBeNull();

    log = [...log, ...marks(0, 19, 1)];
    s = computeState(2, log);
    expect(s.players[0].score).toBe(19);
    expect(s.winner).toBeNull();

    log = [...log, ...marks(0, 19, 1)];
    s = computeState(2, log);
    expect(s.players[0].score).toBe(38);
    expect(s.winner).toBe(0);
  });

  it('solo : victoire à la fermeture des 7 numéros, sans points', () => {
    const s = computeState(1, closeAll(0));
    expect(s.winner).toBe(0);
    expect(s.players[0].score).toBe(0);
  });

  it('solo : une 4e marque sur un numéro fermé est refusée', () => {
    const s = computeState(1, [...marks(0, 20, 3), ...marks(0, 20, 1)]);
    expect(s.players[0].marks[20]).toBe(3);
    expect(s.players[0].score).toBe(0);
    expect(isMarkAllowed(s, 0, 20)).toBe(false);
  });

  it('après victoire, plus aucune marque n’est autorisée ni comptée', () => {
    const s = computeState(2, [...closeAll(0), ...marks(1, 20, 1)]);
    expect(s.winner).toBe(0);
    expect(s.players[1].marks[20]).toBe(0);
    for (const t of TARGETS) {
      expect(isMarkAllowed(s, 0, t)).toBe(false);
      expect(isMarkAllowed(s, 1, t)).toBe(false);
    }
  });

  it('ignore les entrées dont le joueur est hors limites', () => {
    const s = computeState(2, [{ player: 2, target: 20 }, { player: -1, target: 20 }]);
    expect(s.players.map((p) => p.marks[20])).toEqual([0, 0]);
  });
});
