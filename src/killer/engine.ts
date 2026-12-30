import { shuffle } from '../ui/players';
import type { Dart } from '../x01/types';
import { isValidDart } from '../x01/engine';
import type { KillerEntry, KillerPlayerState, KillerSettings, KillerState } from './types';

/** Plus grand numéro attribuable : le bull n'appartient à personne. */
const MAX_NUMBER = 20;

/** Vies de départ du joueur `player` : les siennes s'il a un handicap, sinon celles de la partie. */
export function startLivesOf(settings: KillerSettings, player: number): number {
  return settings.startLives?.[player] ?? settings.lives;
}

/** Index du joueur en vie qui a le numéro `segment`, ou -1. */
function ownerOf(state: KillerState, segment: number): number {
  return state.players.findIndex((p) => p.number === segment && p.lives > 0);
}

/**
 * Vrai si `dart` compte : numéro d'un joueur en vie, permis au joueur actif
 * (le sien seulement tant qu'il n'est pas Killer), double exigé en « Doubles
 * seulement ». Toujours faux une fois la partie terminée.
 */
export function isKillerHit(state: KillerState, settings: KillerSettings, dart: Dart): boolean {
  if (state.winner !== null || !isValidDart(dart)) return false;
  if (settings.doublesOnly && dart.multiplier !== 2) return false;
  const target = ownerOf(state, dart.segment);
  return target !== -1 && (target === state.current || state.players[state.current].killer);
}

/**
 * Recalcule l'état d'une partie de Killer en rejouant le journal. `numbers`
 * donne le numéro de chaque joueur, dans l'ordre de jeu : 2 joueurs ou plus,
 * numéros tous différents (à vérifier par l'appelant).
 *
 * Règles :
 * - toucher son propre numéro rend Killer, jusqu'à la fin et sans rien coûter ;
 * - un Killer qui touche un numéro en jeu, le sien compris, retire à son
 *   joueur 1, 2 ou 3 vies (simple, double, triple), ou 1 en « Doubles
 *   seulement », sans descendre sous 0 ;
 * - à 0 vie, le joueur est éliminé : ses tours sont sautés et son numéro ne
 *   compte plus. S'il s'élimine lui-même, sa volée s'arrête ;
 * - la volée se termine après 3 fléchettes ou sur une entrée « fin de volée »,
 *   même sans fléchette ;
 * - le dernier en vie gagne ; la partie s'arrête et il devient le joueur actif.
 *
 * Sont ignorées, sans consommer de fléchette ni changer `event` (le journal
 * vient du stockage local) : les fléchettes refusées par {@link isKillerHit},
 * les entrées de type inconnu et toute entrée après la victoire.
 */
export function computeKiller(
  numbers: readonly number[],
  settings: KillerSettings,
  log: readonly KillerEntry[],
): KillerState {
  const state: KillerState = {
    players: numbers.map(
      (number, player): KillerPlayerState => ({ number, lives: startLivesOf(settings, player), killer: false }),
    ),
    current: 0,
    darts: 0,
    eliminated: [],
    winner: null,
    event: null,
  };

  /** Termine la volée et passe la main au prochain joueur en vie. */
  const endVolley = (): void => {
    state.darts = 0;
    do state.current = (state.current + 1) % state.players.length;
    while (state.players[state.current].lives === 0);
  };

  for (const entry of log) {
    if (state.winner !== null) break;

    if (entry.kind === 'end') {
      state.event = null;
      endVolley();
    } else if (entry.kind === 'dart') {
      if (!isKillerHit(state, settings, entry)) continue;
      const player = state.current;
      const me = state.players[player];
      state.darts += 1;
      if (!me.killer) {
        // Pas encore Killer : la touche acceptée est forcément sur son propre numéro.
        me.killer = true;
        state.event = { kind: 'killer', player };
      } else {
        const target = ownerOf(state, entry.segment);
        const victim = state.players[target];
        const lost = Math.min(victim.lives, settings.doublesOnly ? 1 : entry.multiplier);
        victim.lives -= lost;
        const out = victim.lives === 0;
        if (out) state.eliminated.push(target);
        const alive = state.players.length - state.eliminated.length;
        state.event = { kind: 'hit', player, target, lost, out, duel: out && alive === 2 };
        if (alive === 1) {
          state.winner = state.players.findIndex((p) => p.lives > 0);
          state.current = state.winner;
          state.darts = 0;
          continue;
        }
      }
      if (state.darts === 3 || me.lives === 0) endVolley();
    }
  }
  return state;
}

/** Gagnant, puis les autres du dernier au premier éliminé. À n'appeler qu'avec un gagnant. */
export function ranking(state: KillerState): number[] {
  return [state.winner as number, ...[...state.eliminated].reverse()];
}

/**
 * Tire au sort `count` numéros différents de 1 à 20. `random` renvoie un
 * nombre de [0, 1[ comme `Math.random` (remplaçable pour les tests).
 */
export function drawKillerNumbers(count: number, random: () => number = Math.random): number[] {
  const all = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1);
  return shuffle(all, random).slice(0, count);
}
