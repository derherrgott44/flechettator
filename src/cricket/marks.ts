import type { GameState, Target } from './types';

/** Nombre de touches qui ferment un numéro, sans handicap. */
export const USUAL_CLOSE = 3;

/** Vrai si `player` a fermé `target` : autant de marques que ce qu'il lui faut. */
export function isClosed(state: GameState, player: number, target: Target): boolean {
  return state.players[player].marks[target] >= state.closes[player];
}

/** Traits d'une marque, dans le dessin où elle est posée. */
export interface MarkShape {
  /** Les deux traits de « ✕ » ; le premier seul fait « / ». */
  strokes: readonly [string, string];
  /** Cercle qui ferme la case : tracé entier, centre et rayon. */
  ring: string;
  center: number;
  radius: number;
}

/** Arc numéro `i` du cercle coupé en `count` morceaux égaux, depuis le haut. */
function arc({ center, radius }: MarkShape, i: number, count: number): string {
  const point = (k: number): string => {
    const angle = (2 * Math.PI * k) / count;
    return `${(center + radius * Math.sin(angle)).toFixed(2)} ${(center - radius * Math.cos(angle)).toFixed(2)}`;
  };
  return `M${point(i)}A${radius} ${radius} 0 0 1 ${point(i + 1)}`;
}

/**
 * Tracés d'une case de `marks` marques, pour un joueur qui ferme en `close`
 * touches (2 à 5), dans l'ordre où ils s'ajoutent : « / », « ✕ », puis le
 * cercle. Avec un handicap, le cercle se ferme en plusieurs fois (2 moitiés à 4
 * touches, 3 tiers à 5) ; à 2 touches, la première donne tout de suite « ✕ ».
 * Un cercle complet veut donc toujours dire « fermé ».
 */
export function markPaths(shape: MarkShape, marks: number, close: number): string[] {
  const [first, second] = shape.strokes;
  const pieces = close - 2;
  const ring = pieces > 1 ? Array.from({ length: pieces }, (_, i) => [arc(shape, i, pieces)]) : [[shape.ring]];
  const steps = close === 2 ? [[first, second], ...ring] : [[first], [second], ...ring];
  return steps.slice(0, Math.max(0, marks)).flat();
}
