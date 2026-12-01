import { shuffle } from '../ui/players';
import { BULL, type Target } from './types';

/** Nombre de cases à fermer dans une partie, quel que soit le mode de numéros. */
export const TARGET_COUNT = 7;

/** Cases du Cricket classique, dans l'ordre d'affichage. */
export const CLASSIC_TARGETS: readonly Target[] = [20, 19, 18, 17, 16, 15, BULL];

/** Toutes les cases qu'on peut choisir : 1 à 20 puis le Bull (ordre des puces de la préparation). */
export const ALL_TARGETS: readonly Target[] = [
  ...Array.from({ length: 20 }, (_, i) => i + 1),
  BULL,
];

/** Façon de choisir les cases : classiques, choisies par les joueurs ou tirées au sort. */
export type NumbersMode = 'classic' | 'custom' | 'random';

/** Modes de numéros connus, pour valider les données relues du stockage. */
export const NUMBERS_MODES: readonly NumbersMode[] = ['classic', 'custom', 'random'];

/**
 * Configuration des numéros d'une partie : ses 7 cases et la façon dont elles
 * ont été choisies, pour que « Rejouer » refasse la même partie (nouveau
 * tirage en `random`, avec ou sans Bull selon `includeBull`, qui ne sert
 * qu'en `random`).
 */
export interface GameNumbers {
  mode: NumbersMode;
  includeBull: boolean;
  targets: Target[];
}

/** Configuration d'une partie Classique (15 à 20 et Bull). */
export function classicNumbers(): GameNumbers {
  return { mode: 'classic', includeBull: true, targets: [...CLASSIC_TARGETS] };
}

/** Trie des cases dans l'ordre d'affichage : du plus grand numéro au plus petit, Bull en dernier. */
export function sortTargets(targets: readonly Target[]): Target[] {
  const rank = (t: Target): number => (t === BULL ? -1 : t);
  return [...targets].sort((a, b) => rank(b) - rank(a));
}

/** Vrai pour une case existante : un entier de 1 à 20, ou 25 (Bull). */
export function isTarget(value: unknown): value is Target {
  return typeof value === 'number' && ALL_TARGETS.includes(value);
}

/** Vrai pour une liste de exactement 7 cases existantes et distinctes (ordre libre). */
export function isValidTargets(value: unknown): value is Target[] {
  return (
    Array.isArray(value) &&
    value.length === TARGET_COUNT &&
    value.every(isTarget) &&
    new Set(value).size === TARGET_COUNT
  );
}

/**
 * Tire au sort les 7 cases d'une partie « Aléatoire », triées pour l'affichage :
 * 6 numéros de 1 à 20 et le Bull si `includeBull`, sinon 7 numéros de 1 à 20.
 * Tirage uniforme sans remise.
 */
export function drawTargets(includeBull: boolean, random: () => number = Math.random): Target[] {
  const numbers = ALL_TARGETS.filter((t) => t !== BULL);
  const drawn = shuffle(numbers, random).slice(0, includeBull ? TARGET_COUNT - 1 : TARGET_COUNT);
  return sortTargets(includeBull ? [...drawn, BULL] : drawn);
}
