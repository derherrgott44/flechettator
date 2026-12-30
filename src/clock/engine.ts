import { BULL } from '../cricket/types';
import { isValidDart } from '../x01/engine';
import type { Dart } from '../x01/types';
import type { ClockSettings, ClockState } from './types';

/** Place de la bulle dans le parcours, juste après le 20. */
export const BULL_STEP = 21;
const DARTS_PER_TURN = 3;

/** Dernière étape du parcours : le 20, ou la bulle. */
export function lastStep({ bull }: ClockSettings): number {
  return bull ? BULL_STEP : BULL_STEP - 1;
}

/** Numéro de la cible qui correspond à une étape du parcours. */
export function segmentOf(step: number): number {
  return step === BULL_STEP ? BULL : step;
}

/** Vrai si `dart` compte : partie en cours, et fléchette ratée (0) ou sur le numéro visé par le joueur actif. */
export function isClockDart(state: ClockState, dart: Dart): boolean {
  if (state.winner !== null || !isValidDart(dart)) return false;
  return dart.segment === 0 || dart.segment === segmentOf(state.players[state.current].target);
}

/**
 * Recalcule l'état d'une partie de Tour de l'horloge en rejouant le journal.
 *
 * Règles :
 * - chacun vise les numéros de 1 à 20 dans l'ordre, puis la bulle si elle est
 *   demandée ; toute la zone du numéro compte ;
 * - une touche avance d'un numéro ou, avec `fast`, de 2 pour un double et de 3
 *   pour un triple. Dépasser le 20 suffit pour finir, mais on s'arrête toujours
 *   à la bulle quand elle est demandée ;
 * - le tour passe après 3 fléchettes, ratées comprises ;
 * - le premier qui finit gagne aussitôt et reste le joueur actif.
 *
 * Les fléchettes refusées par {@link isClockDart} sont ignorées : le journal
 * vient du stockage local.
 */
export function computeClock(playerCount: number, settings: ClockSettings, log: readonly Dart[]): ClockState {
  const state: ClockState = {
    players: Array.from({ length: playerCount }, (_, player) => ({
      target: settings.starts?.[player] ?? 1,
      streak: 0,
      best: 0,
      thrown: 0,
    })),
    current: 0,
    darts: [],
    winner: null,
  };
  for (const dart of log) {
    if (!isClockDart(state, dart)) continue;
    const me = state.players[state.current];
    state.darts.push(dart);
    me.thrown += 1;
    me.streak = dart.segment === 0 ? 0 : me.streak + 1;
    me.best = Math.max(me.best, me.streak);
    if (dart.segment !== 0) {
      me.target =
        me.target === BULL_STEP ? BULL_STEP + 1 : Math.min(BULL_STEP, me.target + (settings.fast ? dart.multiplier : 1));
      if (me.target > lastStep(settings)) {
        state.winner = state.current;
        break;
      }
    }
    if (state.darts.length === DARTS_PER_TURN) {
      state.darts = [];
      state.current = (state.current + 1) % playerCount;
    }
  }
  return state;
}
