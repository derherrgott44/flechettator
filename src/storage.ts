import {
  CLASSIC_TARGETS,
  NUMBERS_MODES,
  TARGET_COUNT,
  classicNumbers,
  isTarget,
  isValidTargets,
  sortTargets,
  type GameNumbers,
  type NumbersMode,
} from './cricket/numbers';
import { VARIANTS, type Mark, type Target, type Variant } from './cricket/types';

/**
 * Version du format de sauvegarde ; à incrémenter à chaque changement incompatible.
 * v2 (évolution V1.4) : ajout des numéros de la partie (`numbers`).
 * v3 (évolution V1.5) : ajout de la variante de la partie (`variant`).
 */
export const SCHEMA_VERSION = 3;

const GAME_KEY = 'flechettator.game';
const RECENT_PLAYERS_KEY = 'flechettator.recentPlayers';
const RANDOM_ORDER_KEY = 'flechettator.randomOrder';
const NUMBERS_KEY = 'flechettator.numbers';
const VARIANT_KEY = 'flechettator.variant';
const MAX_RECENT_PLAYERS = 10;
const MAX_PLAYERS = 4;

/**
 * Partie en cours telle que stockée : noms des joueurs, journal des marques,
 * numéros joués et variante (Standard ou Cut Throat).
 */
export interface SavedGame {
  v: number;
  players: string[];
  log: Mark[];
  numbers: GameNumbers;
  variant: Variant;
}

/**
 * Réglage « Numéros » de la préparation, mémorisé sur l'appareil : mode,
 * sélection « Au choix » (de 0 à 7 cases, triées : elle peut être incomplète)
 * et case « Inclure le Bull » du mode « Aléatoire ».
 */
export interface NumbersSettings {
  mode: NumbersMode;
  custom: Target[];
  includeBull: boolean;
}

export type LoadResult =
  | { status: 'none' }
  | { status: 'ok'; game: SavedGame }
  | { status: 'incompatible' };

/**
 * Copie en mémoire des écritures refusées par `localStorage` (stockage bloqué
 * ou plein) : la session en cours reste jouable, mais rien ne survit au
 * rechargement. Prioritaire sur `localStorage`, qui peut contenir une valeur
 * périmée quand seule l'écriture échoue.
 */
const fallback = new Map<string, string>();

/** Lit une valeur brute ; une exception de `localStorage` vaut « rien de stocké ». */
function readItem(key: string): string | null {
  const kept = fallback.get(key);
  if (kept !== undefined) return kept;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Écrit une valeur brute ; en cas d'échec de `localStorage`, la garde en mémoire. */
function writeItem(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
    fallback.delete(key);
  } catch {
    fallback.set(key, value);
  }
}

/** Efface une valeur ; une exception de `localStorage` est ignorée. */
function removeItem(key: string): void {
  fallback.delete(key);
  try {
    localStorage.removeItem(key);
  } catch {
    // Stockage inaccessible : rien à effacer.
  }
}

/** Lit et décode une valeur JSON ; renvoie `undefined` si absente ou illisible. */
function readJson(key: string): unknown {
  const raw = readItem(key);
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isNumbersMode(value: unknown): value is NumbersMode {
  return NUMBERS_MODES.includes(value as NumbersMode);
}

function isVariant(value: unknown): value is Variant {
  return VARIANTS.includes(value as Variant);
}

/** Numéros d'une partie relus du stockage, ou `null` s'ils sont invalides. */
function readGameNumbers(value: unknown): GameNumbers | null {
  if (typeof value !== 'object' || value === null) return null;
  const { mode, includeBull, targets } = value as Record<string, unknown>;
  if (!isNumbersMode(mode) || typeof includeBull !== 'boolean' || !isValidTargets(targets)) {
    return null;
  }
  return { mode, includeBull, targets: sortTargets(targets) };
}

/**
 * Enregistre la partie en cours en y ajoutant la version du schéma.
 * `variant` absent → Standard.
 */
export function saveGame(game: Omit<SavedGame, 'v' | 'variant'> & { variant?: Variant }): void {
  const saved: SavedGame = {
    v: SCHEMA_VERSION,
    players: game.players,
    log: game.log,
    numbers: game.numbers,
    variant: game.variant ?? 'standard',
  };
  writeItem(GAME_KEY, JSON.stringify(saved));
}

/**
 * Relit la partie sauvegardée.
 *
 * - rien de stocké, JSON illisible ou structure invalide (`players` qui n'est pas
 *   un tableau de 1 à 4 chaînes, `log` qui n'est pas un tableau) → `none` ;
 * - version 1 (avant l'évolution V1.4, sans numéros) → partie Classique en
 *   Standard, renvoyée au format courant, pour ne pas perdre une partie en
 *   cours à la mise à jour ;
 * - version 2 (avant l'évolution V1.5, sans variante) → partie Standard,
 *   renvoyée au format courant ;
 * - version 2 ou 3 dont les numéros sont invalides, ou version 3 dont la
 *   variante est inconnue → `none` (sauvegarde conservée) ;
 * - partie à 1 joueur → toujours Standard, même si `cutthroat` est stocké
 *   (le Cut Throat n'a pas de sens sans adversaire) ;
 * - autre version → `incompatible`, et la sauvegarde est effacée (l'appel
 *   suivant renvoie donc `none`).
 *
 * Les entrées du journal qui ne sont pas des objets (`null`, nombres…) sont
 * écartées ; le contenu des autres n'est pas validé : le moteur ignore déjà les
 * marques invalides en le rejouant.
 */
export function loadGame(): LoadResult {
  const data = readJson(GAME_KEY);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { status: 'none' };
  const { v, players, log } = data as Record<string, unknown>;
  if (v !== 1 && v !== 2 && v !== SCHEMA_VERSION) {
    clearGame();
    return { status: 'incompatible' };
  }
  if (!isStringArray(players) || !Array.isArray(log)) return { status: 'none' };
  if (players.length < 1 || players.length > MAX_PLAYERS) return { status: 'none' };
  const numbers = v === 1 ? classicNumbers() : readGameNumbers((data as Record<string, unknown>).numbers);
  if (!numbers) return { status: 'none' };
  const stored = v === SCHEMA_VERSION ? (data as Record<string, unknown>).variant : 'standard';
  if (!isVariant(stored)) return { status: 'none' };
  const variant: Variant = players.length === 1 ? 'standard' : stored;
  const marks = log.filter((entry): entry is Mark => typeof entry === 'object' && entry !== null);
  return { status: 'ok', game: { v: SCHEMA_VERSION, players, log: marks, numbers, variant } };
}

export function clearGame(): void {
  removeItem(GAME_KEY);
}

/** Joueurs récents, les plus récents d'abord ; valeur absente ou invalide → liste vide. */
export function loadRecentPlayers(): string[] {
  const data = readJson(RECENT_PLAYERS_KEY);
  return isStringArray(data) ? data : [];
}

/**
 * Mémorise les noms d'une partie en tête des joueurs récents.
 *
 * Le dédoublonnage ignore la casse et garde l'écriture la plus récente
 * (« tom » remplace « Tom »). La liste est limitée à 10 noms.
 */
export function rememberPlayers(names: string[]): void {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const name of [...names, ...loadRecentPlayers()]) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(name);
  }
  writeItem(RECENT_PLAYERS_KEY, JSON.stringify(merged.slice(0, MAX_RECENT_PLAYERS)));
}

/**
 * Retire `name` des joueurs récents, quelle que soit la casse (« tom » retire
 * « Tom »). Sans effet si le nom n'y figure pas. Ne touche pas à la partie
 * sauvegardée. En cas d'échec de `localStorage`, la liste réduite est gardée
 * en mémoire le temps de la session, comme pour {@link rememberPlayers}.
 */
export function forgetPlayer(name: string): void {
  const key = name.toLowerCase();
  const recent = loadRecentPlayers();
  const kept = recent.filter((player) => player.toLowerCase() !== key);
  if (kept.length === recent.length) return;
  writeItem(RECENT_PLAYERS_KEY, JSON.stringify(kept));
}

/** Case « Ordre aléatoire » de la préparation : cochée ? Absente ou invalide → non. */
export function loadRandomOrder(): boolean {
  return readJson(RANDOM_ORDER_KEY) === true;
}

/** Mémorise l'état de la case « Ordre aléatoire » (aussi utilisé par « Rejouer »). */
export function saveRandomOrder(on: boolean): void {
  writeItem(RANDOM_ORDER_KEY, JSON.stringify(on));
}

/**
 * Réglage « Numéros » de la préparation. Absent ou illisible → Classique, Bull
 * inclus, sélection « Au choix » égale aux cases classiques. Valeurs
 * corrompues nettoyées champ par champ : mode inconnu → Classique ;
 * `includeBull` non booléen → `true` ; sélection qui n'est pas un tableau →
 * cases classiques, sinon cases valides seulement, sans doublon, triées et
 * limitées à 7.
 */
export function loadNumbersSettings(): NumbersSettings {
  const data = readJson(NUMBERS_KEY);
  const { mode, custom, includeBull } =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  const selection = Array.isArray(custom)
    ? sortTargets([...new Set(custom.filter(isTarget))]).slice(0, TARGET_COUNT)
    : [...CLASSIC_TARGETS];
  return {
    mode: isNumbersMode(mode) ? mode : 'classic',
    custom: selection,
    includeBull: typeof includeBull === 'boolean' ? includeBull : true,
  };
}

/** Mémorise le réglage « Numéros » de la préparation (à chaque changement). */
export function saveNumbersSettings(settings: NumbersSettings): void {
  writeItem(NUMBERS_KEY, JSON.stringify(settings));
}

/** Réglage « Variante » de la préparation ; absent ou invalide → Standard. */
export function loadVariant(): Variant {
  const data = readJson(VARIANT_KEY);
  return isVariant(data) ? data : 'standard';
}

/** Mémorise le réglage « Variante » de la préparation (à chaque changement). */
export function saveVariant(variant: Variant): void {
  writeItem(VARIANT_KEY, JSON.stringify(variant));
}
