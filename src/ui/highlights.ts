import { fr } from '../i18n/fr';
import type { ClockState } from '../clock/types';
import { computeKiller } from '../killer/engine';
import type { SavedKiller, SavedX01 } from '../storage';
import { computeX01 } from '../x01/engine';

/** Un temps fort de la partie : « Meilleure volée », « Tom », « 140 » ; `who` est vide en solo. */
export interface Highlight {
  label: string;
  who: string;
  value: string;
}

/**
 * Temps fort d'une partie de 301 / 501, recalculé à partir du journal : la
 * meilleure volée. Commun au téléphone et à la télé.
 */
export function x01Highlights({ players, settings, log }: Pick<SavedX01, 'players' | 'settings' | 'log'>): Highlight[] {
  const best = players.map(() => 0);
  let state = computeX01(players.length, settings, []);
  for (let i = 1; i <= log.length; i++) {
    const player = state.current;
    const { volleys } = state.players[player];
    state = computeX01(players.length, settings, log.slice(0, i));
    const { volleys: after, lastVolley } = state.players[player];
    if (after > volleys && lastVolley) best[player] = Math.max(best[player], lastVolley.points);
  }
  return leader(fr.bestVolley, players, best);
}

/**
 * Temps forts d'une partie de Killer, recalculés à partir du journal : qui a
 * pris le plus de vies aux autres, et qui s'en est retiré le plus à lui-même
 * (« Contre son camp »). Commun au téléphone et à la télé.
 */
export function killerHighlights({
  players,
  numbers,
  settings,
  log,
}: Pick<SavedKiller, 'players' | 'numbers' | 'settings' | 'log'>): Highlight[] {
  const taken = players.map(() => 0);
  const own = players.map(() => 0);
  let state = computeKiller(numbers, settings, []);
  for (let i = 1; i <= log.length; i++) {
    const previous = state.players;
    state = computeKiller(numbers, settings, log.slice(0, i));
    const { event } = state;
    // Vies inchangées (entrée ignorée par le moteur) : `event` est encore celui d'avant.
    if (event?.kind !== 'hit' || previous[event.target].lives === state.players[event.target].lives) continue;
    (event.target === event.player ? own : taken)[event.player] += event.lost;
  }
  return [...leader(fr.livesTaken, players, taken), ...leader(fr.ownLives, players, own)];
}

/** Temps forts d'un Tour de l'horloge gagné : tours joués par le gagnant et plus longue série de touches. */
export function clockHighlights(players: string[], state: ClockState): Highlight[] {
  const turns = Math.ceil(state.players[state.winner ?? 0].thrown / 3);
  return [
    { label: fr.clockTurns, who: '', value: String(turns) },
    ...leader(fr.clockStreak, players, state.players.map(({ best }) => best)),
  ];
}

/**
 * Le joueur au plus grand nombre. À égalité, les deux noms, ou le nombre de
 * joueurs au-delà. En solo, le nombre seul. Rien si tout est à 0.
 */
function leader(label: string, players: string[], values: number[]): Highlight[] {
  const max = Math.max(...values);
  if (max === 0) return [];
  if (players.length === 1) return [{ label, who: '', value: String(max) }];
  const names = players.filter((_, player) => values[player] === max);
  const who = names.length > 2 ? fr.tiedPlayers(names.length) : names.join(fr.and);
  return [{ label, who, value: String(max) }];
}
