import { USUAL_CLOSE, isClosed } from './marks';
import { applyExtraMark, leads } from './scoring';
import type { GameState, Mark, PlayerState, Target, Variant } from './types';

/** Joueur sans marque ni point sur les cases de la partie. */
function emptyPlayer(targets: readonly Target[]): PlayerState {
  const marks: Record<Target, number> = {};
  for (const t of targets) marks[t] = 0;
  return { marks, score: 0 };
}

/**
 * Indique si un toucher de `player` sur `target` doit être enregistré.
 *
 * Refusé si la partie est terminée, ou si la case est inerte : le joueur a déjà
 * fermé le numéro et tous ses adversaires aussi (en solo, toute case fermée est
 * inerte puisqu'il n'y a aucun adversaire).
 */
export function isMarkAllowed(state: GameState, player: number, target: Target): boolean {
  if (state.winner !== null) return false;
  return !isClosed(state, player, target) || !isDeadTarget(state, target);
}

/** Un numéro est mort quand tous les joueurs l'ont fermé. */
export function isDeadTarget(state: GameState, target: Target): boolean {
  return state.players.every((_, player) => isClosed(state, player, target));
}

/**
 * Vrai si `player` a fermé les 7 cases de la partie et mène au score selon la
 * variante (voir {@link leads}).
 */
function hasWon(state: GameState, player: number): boolean {
  return state.targets.every((t) => isClosed(state, player, t)) && leads(state, player);
}

/**
 * Recalcule l'état de la partie jouée sur les cases `targets` en rejouant le
 * journal des marques.
 *
 * Sont ignorées les entrées dont l'index de joueur est invalide ou dont la
 * case n'est pas une case de la partie (le journal vient du stockage local) et celles non autorisées au moment du
 * rejeu (case inerte, partie terminée). Une marque sur un numéro déjà fermé rapporte
 * des points selon `variant` (voir `applyExtraMark`, Standard par défaut).
 *
 * `closes` : touches qui ferment un numéro, pour chaque joueur (handicap) ; 3 pour
 * tous si absent.
 *
 * Après chaque marque, la victoire est vérifiée pour chaque joueur, dans l'ordre
 * du tour en partant de celui qui vient de marquer : le premier à remplir la
 * condition gagne. En Cut Throat, un
 * joueur ayant déjà tout fermé peut ainsi gagner pendant le tour d'un autre qui
 * fait monter le score d'un adversaire ; en Standard, seul le marqueur peut
 * nouvellement remplir la condition, le comportement est donc inchangé.
 */
export function computeState(
  playerCount: number,
  log: readonly Mark[],
  targets: readonly Target[],
  variant: Variant = 'standard',
  closes?: readonly number[],
): GameState {
  const state: GameState = {
    targets: [...targets],
    variant,
    players: Array.from({ length: playerCount }, () => emptyPlayer(targets)),
    closes: Array.from({ length: playerCount }, (_, player) => closes?.[player] ?? USUAL_CLOSE),
    winner: null,
  };
  for (const { player, target } of log) {
    if (!Number.isInteger(player) || player < 0 || player >= playerCount) continue;
    if (!targets.includes(target)) continue;
    if (!isMarkAllowed(state, player, target)) continue;
    const me = state.players[player];
    if (isClosed(state, player, target)) applyExtraMark(state, player, target);
    me.marks[target] += 1;
    for (let k = 0; k < playerCount; k++) {
      const candidate = (player + k) % playerCount;
      if (hasWon(state, candidate)) {
        state.winner = candidate;
        break;
      }
    }
  }
  return state;
}
