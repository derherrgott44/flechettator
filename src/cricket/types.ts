/**
 * Case du Cricket : un numéro de 1 à 20, ou 25 pour le Bull. Les cases en jeu
 * dans une partie sont dans {@link GameState.targets} (voir `numbers.ts`).
 */
export type Target = number;

/** Valeur du Bull, qui est aussi le nombre de points de chaque marque sur un numéro déjà fermé. */
export const BULL: Target = 25;

/**
 * Variante de Cricket : `standard` (les points vont au marqueur, le plus haut
 * score gagne) ou `cutthroat` (les points vont aux adversaires ouverts, le plus
 * bas score gagne).
 */
export type Variant = 'standard' | 'cutthroat';

/** Variantes proposées, dans l'ordre d'affichage. */
export const VARIANTS: readonly Variant[] = ['standard', 'cutthroat'];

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
  /** Variante jouée, qui fixe les règles de points et de victoire. */
  variant: Variant;
  players: PlayerState[];
  /** Touches qui ferment un numéro, pour chaque joueur : 3, ou de 2 à 5 avec un handicap. */
  closes: number[];
  winner: number | null;
}
