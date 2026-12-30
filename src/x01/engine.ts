import type { Dart, X01Entry, X01PlayerState, X01Settings, X01State } from './types';

/** Plus petit score de départ : depuis 1, on ne peut pas finir en sortie double. */
export const MIN_START = 2;
/** Plus grand score de départ, pour éviter des parties sans fin. */
export const MAX_START = 9999;
/** Plus grand total d'une volée (3 × T20). */
export const MAX_VOLLEY = 180;

/** Points marqués par une fléchette (numéro × multiplicateur). */
export function dartValue(d: Dart): number {
  return d.segment * d.multiplier;
}

/** Vrai pour un double, bull central compris (compte pour l'entrée et la sortie double). */
export function isDouble(d: Dart): boolean {
  return d.multiplier === 2;
}

/**
 * Vrai si la fléchette existe sur la cible : raté (0, simple), 1 à 20 en
 * simple, double ou triple, bull extérieur ou central (pas de triple bull).
 * Le journal venant du stockage local, tout est vérifié.
 */
export function isValidDart(d: Dart): boolean {
  if (d.kind !== 'dart' || !Number.isInteger(d.segment)) return false;
  if (d.multiplier !== 1 && d.multiplier !== 2 && d.multiplier !== 3) return false;
  if (d.segment === 0) return d.multiplier === 1;
  if (d.segment === 25) return d.multiplier !== 3;
  return d.segment >= 1 && d.segment <= 20;
}

/** Valeurs possibles d'une seule fléchette (raté compris). */
function singleDartValues(): Set<number> {
  const values = new Set<number>([0, 25, 50]);
  for (let n = 1; n <= 20; n++) for (const m of [1, 2, 3]) values.add(n * m);
  return values;
}

/** Totaux réalisables en 3 fléchettes, calculés une seule fois. */
const POSSIBLE_VOLLEYS: ReadonlySet<number> = (() => {
  const singles = [...singleDartValues()];
  const totals = new Set<number>();
  for (const a of singles) for (const b of singles) for (const c of singles) totals.add(a + b + c);
  return totals;
})();

/** Vrai si `total` est un entier de 0 à {@link MAX_VOLLEY} réalisable en 3 fléchettes. */
export function isPossibleVolley(total: number): boolean {
  return POSSIBLE_VOLLEYS.has(total);
}

/** Libellé court d'une fléchette : « T20 », « D16 », « 5 », « 25 », « 50 », « 0 ». */
export function dartLabel(d: Dart): string {
  if (d.segment === 25) return d.multiplier === 2 ? '50' : '25';
  if (d.multiplier === 3) return `T${d.segment}`;
  if (d.multiplier === 2) return `D${d.segment}`;
  return String(d.segment);
}

/**
 * Saisie par volée : indique s'il faut demander « Fini sur un double ? » avant
 * d'enregistrer `total` pour le joueur actif (quel que soit le mode de saisie
 * des volées précédentes).
 *
 * Vrai en sortie double quand `total` amène pile à zéro. En entrée double, un
 * joueur pas encore ouvert l'est d'abord par un total > 0 (voir
 * {@link computeX01}) ; avec un total nul il reste fermé et ne peut finir.
 * Faux une fois la partie terminée.
 */
export function needsDoubleConfirm(state: X01State, settings: X01Settings, total: number): boolean {
  if (!settings.doubleOut || state.winner !== null) return false;
  const me = state.players[state.current];
  const opened = me.opened || total > 0;
  return opened && total === me.remaining;
}

/**
 * Vrai si amener le score à `after` est un bust : sous zéro ou, en sortie
 * double, reste 1 ou zéro atteint sans double (`onDouble`).
 */
function isBust(after: number, settings: X01Settings, onDouble: boolean): boolean {
  if (after < 0) return true;
  if (!settings.doubleOut) return false;
  return after === 1 || (after === 0 && !onDouble);
}

/** Score de départ du joueur `player` : le sien s'il a un handicap, sinon celui de la partie. */
export function startOf(settings: X01Settings, player: number): number {
  return settings.starts?.[player] ?? settings.start;
}

/**
 * Recalcule l'état d'une partie X01 à `playerCount` joueurs (1 en solo) en
 * rejouant le journal.
 *
 * Chaque joueur part de son score de départ ({@link startOf}). Une volée appartient au joueur actif
 * et se termine après 3 fléchettes, une entrée « fin de volée », un bust ou la
 * victoire ; elle compte alors une volée de plus au joueur, ajoute les points
 * retenus (0 en cas de bust), devient sa dernière volée (`lastVolley`) et passe
 * la main au suivant, sauf victoire. Une entrée par volée termine toujours la
 * volée. Le mode de saisie se changeant entre deux volées, le journal peut
 * mêler les deux modes : chaque volée est saisie soit par son total, soit
 * fléchette par fléchette.
 *
 * Règles :
 * - entrée double : tant que le joueur n'est pas ouvert, ses fléchettes ne
 *   comptent pas ; le double (ou bull central) qui l'ouvre compte. En saisie
 *   par volée, un total > 0 l'ouvre, 0 le laisse fermé ;
 * - bust (voir {@link isBust}) : le score et l'ouverture reviennent à leur
 *   valeur de début de volée ; en saisie par volée, atteindre zéro en sortie
 *   double sans `doubleFinish` vrai est un bust ;
 * - le premier joueur à zéro gagne ; la partie s'arrête.
 *
 * Sont ignorées (le journal vient du stockage local) : les fléchettes
 * invalides, les `Volley` dont le total est impossible, les `Volley` reçues
 * alors que la volée en cours a déjà des fléchettes (l'écran ne le permet
 * pas : une volée commencée fléchette par fléchette se termine ainsi) et
 * toute entrée après la victoire.
 * `doubleFinish` n'a d'effet que si la volée amène pile à zéro en sortie double.
 *
 * `lastBust` indique si la dernière entrée acceptée a provoqué un bust.
 */
export function computeX01(playerCount: number, settings: X01Settings, log: readonly X01Entry[]): X01State {
  const state: X01State = {
    players: Array.from(
      { length: playerCount },
      (_, player): X01PlayerState => ({
        remaining: startOf(settings, player),
        opened: !settings.doubleIn,
        points: 0,
        volleys: 0,
        lastVolley: null,
      }),
    ),
    current: 0,
    darts: [],
    winner: null,
    lastBust: false,
  };
  // Score et ouverture du joueur actif au début de sa volée, restaurés en cas de bust.
  let volleyStart = { remaining: startOf(settings, 0), opened: !settings.doubleIn };

  /** Termine la volée du joueur actif et passe la main, sauf victoire. */
  const endVolley = (bust: boolean): void => {
    const me = state.players[state.current];
    if (bust) {
      me.remaining = volleyStart.remaining;
      me.opened = volleyStart.opened;
    }
    const points = volleyStart.remaining - me.remaining;
    me.points += points;
    me.volleys += 1;
    me.lastVolley = { points, bust };
    state.darts = [];
    state.lastBust = bust;
    if (state.winner !== null) return;
    state.current = (state.current + 1) % playerCount;
    const next = state.players[state.current];
    volleyStart = { remaining: next.remaining, opened: next.opened };
  };

  for (const entry of log) {
    if (state.winner !== null) break;
    const me = state.players[state.current];

    if (entry.kind === 'dart') {
      if (!isValidDart(entry)) continue;
      state.lastBust = false;
      state.darts.push(entry);
      if (!me.opened && isDouble(entry)) me.opened = true;
      if (me.opened) {
        const after = me.remaining - dartValue(entry);
        if (isBust(after, settings, isDouble(entry))) {
          endVolley(true);
          continue;
        }
        me.remaining = after;
        if (after === 0) {
          state.winner = state.current;
          endVolley(false);
          continue;
        }
      }
      if (state.darts.length === 3) endVolley(false);
    } else if (entry.kind === 'end') {
      endVolley(false);
    } else if (entry.kind === 'volley') {
      if (state.darts.length > 0 || !isPossibleVolley(entry.total)) continue;
      if (!me.opened && entry.total > 0) me.opened = true;
      if (me.opened) {
        const after = me.remaining - entry.total;
        if (isBust(after, settings, entry.doubleFinish === true)) {
          endVolley(true);
          continue;
        }
        me.remaining = after;
        if (after === 0) state.winner = state.current;
      }
      endVolley(false);
    }
  }
  return state;
}
