/**
 * Mode de saisie de l'écran de partie : total de la volée, ou fléchette par
 * fléchette. Ce n'est pas un réglage de la partie : il se change entre deux
 * volées et une même partie peut mêler les deux (voir `computeX01`).
 */
export type X01Input = 'volley' | 'dart';

/** Modes de saisie proposés, dans l'ordre d'affichage. */
export const X01_INPUTS: readonly X01Input[] = ['volley', 'dart'];

/** Réglages d'une partie X01 (301, 501, 701 ou départ libre). */
export interface X01Settings {
  /** Score de départ de chaque joueur. */
  start: number;
  doubleIn: boolean;
  doubleOut: boolean;
  /** Handicap : score de départ de chaque joueur, dans l'ordre de jeu ; absent si tous partent de `start`. */
  starts?: number[];
}

/**
 * Entrée du journal en saisie par fléchette. `segment` vaut 0 (raté), 1 à 20
 * ou 25 (bull) ; le bull central est `{ segment: 25, multiplier: 2 }`.
 */
export interface Dart {
  kind: 'dart';
  segment: number;
  multiplier: 1 | 2 | 3;
}

/** Entrée du journal en saisie par fléchette : fin de volée, complétée par des ratés. */
export interface EndVolley {
  kind: 'end';
}

/**
 * Entrée du journal en saisie par volée : total de la volée et, pour une volée
 * qui atteint zéro en sortie double, la réponse à « Fini sur un double ? ».
 */
export interface Volley {
  kind: 'volley';
  total: number;
  doubleFinish?: boolean;
}

/** Entrée du journal d'une partie X01 ; le joueur se déduit de l'ordre de jeu. */
export type X01Entry = Dart | EndVolley | Volley;

/** État d'un joueur. */
export interface X01PlayerState {
  /** Score restant, volée en cours comprise. */
  remaining: number;
  /** Faux tant que le joueur n'a pas touché de double en entrée double. */
  opened: boolean;
  /** Points retenus sur les volées terminées (un bust compte 0). */
  points: number;
  /** Nombre de volées terminées, bust et volée gagnante compris. */
  volleys: number;
  /**
   * Dernière volée terminée : points retenus (0 en cas de bust) ; `null` avant
   * la première. La volée en cours n'y figure pas.
   */
  lastVolley: { points: number; bust: boolean } | null;
}

/** État de la partie, recalculé à partir du journal. */
export interface X01State {
  players: X01PlayerState[];
  /** Index du joueur actif. */
  current: number;
  /** Fléchettes de la volée en cours du joueur `current`. */
  darts: Dart[];
  winner: number | null;
  /** La dernière entrée rejouée a provoqué un bust. */
  lastBust: boolean;
}
