import type { Dart } from '../x01/types';

/** Réglages d'une partie de Tour de l'horloge. */
export interface ClockSettings {
  /** Un double avance de 2 numéros et un triple de 3 ; sinon, toute touche avance d'un seul. */
  fast: boolean;
  /** Après le 20, il faut encore toucher la bulle. */
  bull: boolean;
  /** Handicap : premier numéro de chaque joueur, dans l'ordre de jeu ; absent si tous partent du 1. */
  starts?: number[];
}

export interface ClockPlayerState {
  /** Numéro visé : 1 à 20, {@link BULL_STEP} pour la bulle ; au-delà du dernier, le joueur a fini. */
  target: number;
  /** Touches d'affilée en cours, et la plus longue série de la partie. */
  streak: number;
  best: number;
  /** Fléchettes lancées depuis le début, ratées comprises. */
  thrown: number;
}

export interface ClockState {
  players: ClockPlayerState[];
  /** Joueur dont c'est le tour ; le gagnant une fois la partie finie. */
  current: number;
  /** Fléchettes déjà lancées dans le tour en cours (0 à 2, 3 au plus pour le tour gagnant). */
  darts: Dart[];
  winner: number | null;
}
