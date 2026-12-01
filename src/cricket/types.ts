/**
 * Case du Cricket : un numéro de 1 à 20, ou 25 pour le Bull. Les cases en jeu
 * dans une partie sont dans {@link GameState.targets} (voir `numbers.ts`).
 */
export type Target = number;

/** Valeur du Bull, qui est aussi le nombre de points de chaque marque au-delà de la 3ᵉ. */
export const BULL: Target = 25;

/** Entrée du journal de partie : une marque d'un joueur (index 0..n-1) sur une case. */
export interface Mark {
  player: number;
  target: Target;
}

/** État d'un joueur : marques acceptées par case de la partie (peut dépasser 3) et score. */
export interface PlayerState {
  marks: Record<Target, number>;
  score: number;
}

/** État de la partie, recalculé à partir du journal. */
export interface GameState {
  /** Les 7 cases de la partie, dans l'ordre d'affichage. */
  targets: Target[];
  players: PlayerState[];
  winner: number | null;
}
