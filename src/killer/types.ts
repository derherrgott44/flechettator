import type { Dart, EndVolley } from '../x01/types';

/** Nombre de vies de départ. */
export type KillerLives = 3 | 5;

/** Réglages d'une partie de Killer. */
export interface KillerSettings {
  lives: KillerLives;
  /** Vrai : seuls les doubles comptent, pour 1 vie. Faux : simple, double, triple retirent 1, 2, 3 vies. */
  doublesOnly: boolean;
  /** Handicap : vies de départ de chaque joueur (1 à 5), dans l'ordre de jeu ; absent si tous en ont `lives`. */
  startLives?: number[];
}

/** Entrée du journal d'une partie de Killer ; le joueur se déduit de l'ordre de jeu. */
export type KillerEntry = Dart | EndVolley;

/** État d'un joueur. */
export interface KillerPlayerState {
  /** Numéro tiré au sort, de 1 à 20, différent pour chaque joueur. */
  number: number;
  /** Vies restantes ; 0 : éliminé. */
  lives: number;
  /** Vrai dès que le joueur a touché son propre numéro, jusqu'à la fin. */
  killer: boolean;
}

/**
 * Ce que la dernière entrée a provoqué ; `target === player` : il s'est touché
 * lui-même. `lost` : vies réellement perdues ; `out` : la cible est éliminée ;
 * `duel` : cette élimination laisse 2 joueurs, dans une partie commencée à 3
 * ou plus.
 */
export type KillerEvent =
  | { kind: 'killer'; player: number }
  | { kind: 'hit'; player: number; target: number; lost: number; out: boolean; duel: boolean };

/** État de la partie, recalculé à partir du journal. */
export interface KillerState {
  players: KillerPlayerState[];
  /** Index du joueur actif ; le gagnant une fois la partie finie. */
  current: number;
  /** Fléchettes déjà lancées de la volée en cours (0 à 2). */
  darts: number;
  /** Joueurs éliminés, du premier au dernier. */
  eliminated: number[];
  winner: number | null;
  /** `null` si la dernière entrée acceptée est une fin de volée, ou sans entrée. */
  event: KillerEvent | null;
}
