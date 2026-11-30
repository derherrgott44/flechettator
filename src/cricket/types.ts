/** Numéros en jeu au Cricket, dans l'ordre d'affichage (25 = Bull). */
export const TARGETS = [20, 19, 18, 17, 16, 15, 25] as const; // 25 = Bull

export type Target = (typeof TARGETS)[number];

/** Entrée du journal de partie : une marque d'un joueur (index 0..n-1) sur un numéro. */
export interface Mark {
  player: number;
  target: Target;
}

/** État d'un joueur : marques acceptées par numéro (peut dépasser 3) et score. */
export interface PlayerState {
  marks: Record<Target, number>;
  score: number;
}

/** État de la partie, recalculé à partir du journal. */
export interface GameState {
  players: PlayerState[];
  winner: number | null;
}
