import type { GameState, Target } from './types';

/**
 * Points rapportés par une marque au-delà de la 3ᵉ (règle Cricket Standard).
 *
 * Le joueur marque la valeur du numéro (Bull = 25) si au moins un adversaire
 * n'a pas encore fermé ce numéro (< 3 marques), sinon 0. Sans adversaire
 * (partie solo), aucun point n'est marqué.
 *
 * Seul endroit à modifier pour ajouter les variantes Cut-Throat ou No Score.
 */
export function scoreForExtraMark(state: GameState, player: number, target: Target): number {
  const opponentOpen = state.players.some((p, i) => i !== player && p.marks[target] < 3);
  return opponentOpen ? target : 0;
}
