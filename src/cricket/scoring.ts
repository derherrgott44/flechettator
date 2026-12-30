import { isClosed } from './marks';
import type { GameState, Target } from './types';

/**
 * Applique les points d'une marque de `player` sur `target`, qu'il a déjà fermé,
 * selon la variante de la partie. Seul endroit des règles de points.
 *
 * - Standard : le joueur marque la valeur du numéro (Bull = 25) si au moins un
 *   adversaire n'a pas encore fermé ce numéro, sinon rien. Sans
 *   adversaire (partie solo), aucun point n'est marqué.
 * - Cut Throat : la valeur du numéro est ajoutée au score de chaque adversaire
 *   qui n'a pas fermé ce numéro ; le score du marqueur ne change pas.
 */
export function applyExtraMark(state: GameState, player: number, target: Target): void {
  const openOpponents = state.players.filter((_, i) => i !== player && !isClosed(state, i, target));
  if (state.variant === 'cutthroat') {
    for (const p of openOpponents) p.score += target;
  } else if (openOpponents.length > 0) {
    state.players[player].score += target;
  }
}

/**
 * Vrai si `player` est en tête au sens de la variante : score ≥ celui de chaque
 * joueur en Standard, ≤ celui de chaque joueur en Cut Throat (égalité comprise).
 */
export function leads(state: GameState, player: number): boolean {
  const mine = state.players[player].score;
  return state.variant === 'cutthroat'
    ? state.players.every((p) => p.score >= mine)
    : state.players.every((p) => p.score <= mine);
}
