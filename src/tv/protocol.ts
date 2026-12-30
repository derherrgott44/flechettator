import type { KillerSettings } from '../killer/types';
import {
  MAX_PLAYERS,
  isKillerNumbers,
  parseSavedGame,
  readKillerSettings,
  type GameKind,
  type SavedGame,
} from '../storage';
import { MAX_NAME_LENGTH } from '../ui/players';

/**
 * Version des messages échangés avec la télé ; à incrémenter à chaque
 * changement incompatible, et aussi quand `SCHEMA_VERSION` (format de la
 * partie, transmise telle quelle) change.
 */
export const TV_PROTOCOL = 4;

/**
 * Silence de l'autre côté au bout duquel la liaison est perdue (ms) : PeerJS ne
 * signale pas la mise en veille d'un appareil.
 */
export const SILENCE_MS = 8000;

/**
 * Partie affichée, ou null hors de l'écran de partie. `live` : saisie qui vient
 * d'être faite. `noel` : thème de Noël actif sur le téléphone ; absent si le
 * téléphone a une version antérieure au thème.
 */
export interface StateMessage {
  t: 'state';
  v: number;
  game: SavedGame | null;
  live: boolean;
  noel?: boolean;
}

/** Tirage en cours sur le téléphone. `order[k]` : indice dans `players` du joueur qui jouera en position k. */
export interface DrawMessage {
  t: 'draw';
  players: string[];
  order: number[];
  phase: 'shuffle' | 'reveal';
}

/** Numéros tirés au sort pour une partie de Killer ; `numbers[i]` est celui de `players[i]`. */
export interface NumbersMessage {
  t: 'numbers';
  players: string[];
  numbers: number[];
  settings: KillerSettings;
}

/**
 * Partie en préparation sur le téléphone. `options` : réglages en toutes
 * lettres, tels qu'ils s'affichent. `players` : noms dans l'ordre de jeu, vides
 * tant qu'ils ne sont pas saisis. Une télé plus ancienne ignore ce message.
 */
export interface SetupMessage {
  t: 'setup';
  kind: GameKind;
  options: string[];
  players: string[];
}

/** Bornes des réglages d'une préparation : nombre, et longueur de chacun. */
const MAX_OPTIONS = 5;
const MAX_OPTION_LENGTH = 40;

/** Messages du téléphone vers la télé. */
export type PhoneMessage = StateMessage | DrawMessage | NumbersMessage | SetupMessage | { t: 'ping' };

/** Messages de la télé vers le téléphone ; `replaced` : un autre téléphone a pris la main. */
export type TvMessage = { t: 'hello'; v: number } | { t: 'pong' } | { t: 'replaced' };

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** Noms d'un tirage (ordre ou numéros) : 2 à 6 textes de la longueur permise. */
function isDrawPlayers(value: unknown): value is string[] {
  return isTexts(value, 2, MAX_PLAYERS, MAX_NAME_LENGTH);
}

/** Tirage au sort relu de `record`, ou `null` s'il est invalide. */
function parseDraw({ players, order, phase }: Record<string, unknown>): DrawMessage | null {
  if (phase !== 'shuffle' && phase !== 'reveal') return null;
  if (!isDrawPlayers(players)) return null;
  if (!Array.isArray(order) || order.length !== players.length) return null;
  // Même longueur et chaque indice présent : une permutation.
  if (!players.every((_, i) => order.includes(i))) return null;
  return { t: 'draw', players, order, phase };
}

/** Numéros du Killer relus de `record`, ou `null` s'ils sont invalides. */
function parseNumbers({ players, numbers, settings }: Record<string, unknown>): NumbersMessage | null {
  if (!isDrawPlayers(players)) return null;
  const read = readKillerSettings(settings, players.length);
  if (!read || !isKillerNumbers(numbers, players.length)) return null;
  return { t: 'numbers', players, numbers, settings: read };
}

/** Liste de `min` à `max` textes d'au plus `length` caractères. */
function isTexts(value: unknown, min: number, max: number, length: number): value is string[] {
  return (
    Array.isArray(value) &&
    value.length >= min &&
    value.length <= max &&
    value.every((text) => typeof text === 'string' && text.length <= length)
  );
}

/** Préparation relue de `record`, ou `null` si elle est invalide. */
function parseSetup({ kind, options, players }: Record<string, unknown>): SetupMessage | null {
  if (kind !== 'x01' && kind !== 'cricket' && kind !== 'killer' && kind !== 'clock') return null;
  if (!isTexts(options, 0, MAX_OPTIONS, MAX_OPTION_LENGTH)) return null;
  if (!isTexts(players, 1, MAX_PLAYERS, MAX_NAME_LENGTH)) return null;
  return { t: 'setup', kind, options, players };
}

/**
 * Message du téléphone reçu par la télé, ou `null` s'il est invalide (type
 * inconnu, partie mal formée…).
 *
 * Un état d'une autre version que {@link TV_PROTOCOL} reste lisible, pour que
 * la télé puisse réagir à l'écart : seule sa version `v` est lue, le reste
 * peut avoir une forme inconnue ; il est rendu sans partie et sans `live`.
 * Un thème de Noël (`noel`) qui n'est pas un booléen est ignoré.
 */
export function parsePhoneMessage(data: unknown): PhoneMessage | null {
  const record = asRecord(data);
  if (record?.t === 'ping') return { t: 'ping' };
  if (record?.t === 'draw') return parseDraw(record);
  if (record?.t === 'numbers') return parseNumbers(record);
  if (record?.t === 'setup') return parseSetup(record);
  if (record?.t !== 'state') return null;
  const { v, live } = record;
  if (typeof v !== 'number') return null;
  if (v !== TV_PROTOCOL) return { t: 'state', v, game: null, live: false };
  if (typeof live !== 'boolean') return null;
  const game = record.game === null ? null : parseSavedGame(record.game);
  if (!game && record.game !== null) return null;
  const message: StateMessage = { t: 'state', v, game, live };
  if (typeof record.noel === 'boolean') message.noel = record.noel;
  return message;
}

/**
 * Message de la télé reçu par le téléphone, ou `null` s'il est invalide. Toute
 * version numérique est acceptée.
 */
export function parseTvMessage(data: unknown): TvMessage | null {
  const record = asRecord(data);
  if (record?.t === 'pong' || record?.t === 'replaced') return { t: record.t };
  if (record?.t === 'hello' && typeof record.v === 'number') return { t: 'hello', v: record.v };
  return null;
}

/** Code affiché par la télé : exactement 6 chiffres, sans espace. */
export function isTvCode(code: string): boolean {
  return /^[0-9]{6}$/.test(code);
}
