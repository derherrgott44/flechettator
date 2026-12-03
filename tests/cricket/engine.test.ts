import { describe, expect, it } from 'vitest';
import { computeState, isDeadTarget, isMarkAllowed } from '../../src/cricket/engine';
import { CLASSIC_TARGETS } from '../../src/cricket/numbers';
import type { Mark, Target } from '../../src/cricket/types';

/** Produit `n` entrées de journal pour `player` sur `target`. */
function marks(player: number, target: Target, n: number): Mark[] {
  return Array.from({ length: n }, () => ({ player, target }));
}

/** Ferme pour `player` les 7 cases de `targets` (Classique par défaut). */
function closeAll(player: number, targets: readonly Target[] = CLASSIC_TARGETS): Mark[] {
  return targets.flatMap((t) => marks(player, t, 3));
}

describe('computeState', () => {
  it('journal vide à 2 joueurs : tout à zéro, pas de vainqueur', () => {
    const s = computeState(2, [], CLASSIC_TARGETS);
    expect(s.players.map((p) => p.score)).toEqual([0, 0]);
    expect(s.winner).toBeNull();
    for (const p of s.players) {
      for (const t of CLASSIC_TARGETS) expect(p.marks[t]).toBe(0);
    }
  });

  it('une 4e marque rapporte la valeur du numéro si un adversaire est ouvert', () => {
    const s = computeState(2, marks(0, 20, 4), CLASSIC_TARGETS);
    expect(s.players[0].marks[20]).toBe(4);
    expect(s.players[0].score).toBe(20);
  });

  it('case inerte quand tous ont fermé : marque ignorée, numéro mort', () => {
    const s = computeState(2, [...marks(0, 20, 3), ...marks(1, 20, 3), ...marks(0, 20, 1)], CLASSIC_TARGETS);
    expect(s.players[0].marks[20]).toBe(3);
    expect(s.players[0].score).toBe(0);
    expect(isMarkAllowed(s, 0, 20)).toBe(false);
    expect(isDeadTarget(s, 20)).toBe(true);
  });

  it('Bull vaut 25 points par marque supplémentaire', () => {
    const s = computeState(2, marks(0, 25, 5), CLASSIC_TARGETS);
    expect(s.players[0].score).toBe(50);
  });

  it('à 3 joueurs, il suffit d’un adversaire ouvert pour marquer', () => {
    const s = computeState(3, [...marks(0, 20, 3), ...marks(1, 20, 3), ...marks(0, 20, 1)], CLASSIC_TARGETS);
    expect(s.players[0].score).toBe(20);
    expect(isDeadTarget(s, 20)).toBe(false);
  });

  it('victoire quand les 7 numéros sont fermés à égalité de score', () => {
    const s = computeState(2, closeAll(0), CLASSIC_TARGETS);
    expect(s.winner).toBe(0);
  });

  it('fermé mais mené : la partie continue jusqu’à repasser devant', () => {
    let log: Mark[] = [...marks(1, 20, 4), ...closeAll(0)];
    let s = computeState(2, log, CLASSIC_TARGETS);
    expect(s.players[1].score).toBe(20);
    expect(s.winner).toBeNull();

    log = [...log, ...marks(0, 20, 1)];
    s = computeState(2, log, CLASSIC_TARGETS);
    expect(s.players[0].score).toBe(0);
    expect(s.winner).toBeNull();

    log = [...log, ...marks(0, 19, 1)];
    s = computeState(2, log, CLASSIC_TARGETS);
    expect(s.players[0].score).toBe(19);
    expect(s.winner).toBeNull();

    log = [...log, ...marks(0, 19, 1)];
    s = computeState(2, log, CLASSIC_TARGETS);
    expect(s.players[0].score).toBe(38);
    expect(s.winner).toBe(0);
  });

  it('solo : victoire à la fermeture des 7 numéros, sans points', () => {
    const s = computeState(1, closeAll(0), CLASSIC_TARGETS);
    expect(s.winner).toBe(0);
    expect(s.players[0].score).toBe(0);
  });

  it('solo : une 4e marque sur un numéro fermé est refusée', () => {
    const s = computeState(1, [...marks(0, 20, 3), ...marks(0, 20, 1)], CLASSIC_TARGETS);
    expect(s.players[0].marks[20]).toBe(3);
    expect(s.players[0].score).toBe(0);
    expect(isMarkAllowed(s, 0, 20)).toBe(false);
  });

  it('après victoire, plus aucune marque n’est autorisée ni comptée', () => {
    const s = computeState(2, [...closeAll(0), ...marks(1, 20, 1)], CLASSIC_TARGETS);
    expect(s.winner).toBe(0);
    expect(s.players[1].marks[20]).toBe(0);
    for (const t of CLASSIC_TARGETS) {
      expect(isMarkAllowed(s, 0, t)).toBe(false);
      expect(isMarkAllowed(s, 1, t)).toBe(false);
    }
  });

  it('ignore les entrées dont le joueur est hors limites', () => {
    const s = computeState(2, [{ player: 2, target: 20 }, { player: -1, target: 20 }], CLASSIC_TARGETS);
    expect(s.players.map((p) => p.marks[20])).toEqual([0, 0]);
  });
});

describe('partie sur des cases choisies', () => {
  const CUSTOM: Target[] = [14, 9, 6, 5, 3, 2, 1];

  it('garde les cases de la partie dans l’état', () => {
    expect(computeState(2, [], CUSTOM).targets).toEqual(CUSTOM);
  });

  it('marques et points à la valeur du numéro', () => {
    const s = computeState(2, marks(0, 3, 5), CUSTOM);
    expect(s.players[0].marks[3]).toBe(5);
    expect(s.players[0].score).toBe(6);
  });

  it('marque sur une case hors de la partie : ignorée', () => {
    const s = computeState(2, marks(0, 20, 4), CUSTOM);
    expect(s.players[0].marks[20]).toBeUndefined();
    expect(s.players[0].score).toBe(0);
  });

  it('victoire en fermant les 7 cases choisies', () => {
    const log = closeAll(0, CUSTOM);
    expect(computeState(2, log, CUSTOM).winner).toBe(0);
    expect(computeState(2, log, CLASSIC_TARGETS).winner).toBeNull();
  });

  it('numéro mort quand tous les joueurs ont fermé une case choisie', () => {
    const s = computeState(2, [...marks(0, 6, 3), ...marks(1, 6, 3)], CUSTOM);
    expect(isDeadTarget(s, 6)).toBe(true);
    expect(isMarkAllowed(s, 0, 6)).toBe(false);
  });
});

describe('Cut Throat', () => {
  it('une 4e marque donne la valeur du numéro à chaque adversaire ouvert', () => {
    const s = computeState(3, [...marks(2, 20, 3), ...marks(0, 20, 4)], CLASSIC_TARGETS, 'cutthroat');
    expect(s.players.map((p) => p.score)).toEqual([0, 20, 0]);
  });

  it('le Bull donne 25 points par marque en trop', () => {
    const s = computeState(2, marks(0, 25, 5), CLASSIC_TARGETS, 'cutthroat');
    expect(s.players[1].score).toBe(50);
  });

  it('numéro mort : marque ignorée', () => {
    const s = computeState(2, [...marks(0, 20, 3), ...marks(1, 20, 3), ...marks(0, 20, 1)], CLASSIC_TARGETS, 'cutthroat');
    expect(s.players.map((p) => p.score)).toEqual([0, 0]);
  });

  it('gagne en fermant tout avec le score le plus bas (égalité comprise)', () => {
    const s = computeState(2, closeAll(0), CLASSIC_TARGETS, 'cutthroat');
    expect(s.winner).toBe(0);
  });

  it('ne gagne pas en fermant tout avec un score plus haut', () => {
    // J1 ferme le 20 et donne 40 points à J0, puis J0 ferme tout.
    const log = [...marks(1, 20, 5), ...closeAll(0)];
    const s = computeState(2, log, CLASSIC_TARGETS, 'cutthroat');
    expect(s.players[0].score).toBe(40);
    expect(s.winner).toBeNull();
  });

  it("victoire d'un joueur fermé quand un autre le fait passer devant", () => {
    // J1 ferme le 20 et donne 2×20 à J0 et J2 ; J0 ferme tout (40, ne gagne pas : J1 a 0) ;
    // J2 ferme le 20 (mort) puis le 19 et donne 3×19 à J1, seul ouvert sur le 19 :
    // J1 = 57 > 40 = J0 = J2 → J0 gagne pendant le tour de J2.
    const log = [
      ...marks(1, 20, 5),
      ...closeAll(0),
      ...marks(2, 20, 3),
      ...marks(2, 19, 6),
    ];
    const s = computeState(3, log, CLASSIC_TARGETS, 'cutthroat');
    expect(s.players.map((p) => p.score)).toEqual([40, 57, 40]);
    expect(s.winner).toBe(0);
  });

  it('solo : aucun point', () => {
    const s = computeState(1, marks(0, 20, 5), CLASSIC_TARGETS, 'cutthroat');
    expect(s.players[0].score).toBe(0);
  });

  it('sans variante, computeState joue en Standard', () => {
    expect(computeState(2, marks(0, 20, 4), CLASSIC_TARGETS).players[0].score).toBe(20);
  });
});
