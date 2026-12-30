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
import type { ClockSettings } from './clock/types';
import type { KillerEntry, KillerLives, KillerSettings } from './killer/types';
import { MAX_START, MIN_START } from './x01/engine';
import { X01_INPUTS, type Dart, type X01Entry, type X01Input, type X01Settings } from './x01/types';

/**
 * Version du format de sauvegarde ; à incrémenter à chaque changement incompatible.
 * v2 (évolution V1.4) : ajout des numéros de la partie (`numbers`).
 * v3 (évolution V1.5) : ajout de la variante de la partie (`variant`).
 * v4 (évolution 301 / 501) : ajout du jeu de la partie (`game`), Cricket ou X01.
 * v5 (évolution Killer) : ajout du jeu Killer ; Cricket et X01 inchangés. Le Tour
 * de l'horloge s'y est ajouté sans changer les autres jeux.
 */
export const SCHEMA_VERSION = 5;

const GAME_KEY = 'flechettator.game';
const RECENT_PLAYERS_KEY = 'flechettator.recentPlayers';
const RANDOM_ORDER_KEY = 'flechettator.randomOrder';
const NUMBERS_KEY = 'flechettator.numbers';
const VARIANT_KEY = 'flechettator.variant';
const GAME_KIND_KEY = 'flechettator.gameKind';
const X01_KEY = 'flechettator.x01';
const KILLER_KEY = 'flechettator.killer';
const CLOCK_KEY = 'flechettator.clock';
const HANDICAPS_KEY = 'flechettator.handicaps';
const TV_CODE_KEY = 'flechettator.tvCode';
const TV_HOST_CODE_KEY = 'flechettator.tvHostCode';
const TV_CELEBRATION_KEY = 'flechettator.tvCelebration';
const NOEL_KEY = 'flechettator.noel';
const MAX_RECENT_PLAYERS = 10;
/** Nombre maximal de joueurs d'une partie, quel que soit le jeu. */
export const MAX_PLAYERS = 6;
/** Nombre minimal de joueurs d'une partie de Killer. */
export const MIN_KILLER_PLAYERS = 2;
/** Plus grand numéro d'un joueur de Killer : le bull n'appartient à personne. */
const MAX_KILLER_NUMBER = 20;
/** Plus grand nombre de vies d'un joueur de Killer. */
const MAX_KILLER_LIVES = 5;

/** Plus grand premier numéro d'un joueur au Tour de l'horloge, avec un handicap. */
export const MAX_CLOCK_START = 15;

/** Jeu d'une partie : Cricket, X01 (301, 501, 701 ou départ libre), Killer ou Tour de l'horloge. */
export type GameKind = 'cricket' | 'x01' | 'killer' | 'clock';

/**
 * Partie de Cricket telle que stockée : noms des joueurs, journal des marques,
 * numéros joués et variante (Standard ou Cut Throat).
 */
export interface SavedCricket {
  v: number;
  game: 'cricket';
  players: string[];
  log: Mark[];
  numbers: GameNumbers;
  variant: Variant;
  /** Handicap : touches qui ferment un numéro, pour chaque joueur (2 à 5) ; absent si 3 pour tous. */
  closes?: number[];
}

/** Partie X01 telle que stockée : noms des joueurs, réglages et journal de la partie. */
export interface SavedX01 {
  v: number;
  game: 'x01';
  players: string[];
  settings: X01Settings;
  log: X01Entry[];
}

/**
 * Partie de Killer telle que stockée : noms des joueurs, numéro de chacun (dans
 * le même ordre), réglages et journal de la partie.
 */
export interface SavedKiller {
  v: number;
  game: 'killer';
  players: string[];
  numbers: number[];
  settings: KillerSettings;
  log: KillerEntry[];
}

/** Partie de Tour de l'horloge telle que stockée : noms des joueurs, réglages et fléchettes, ratées comprises. */
export interface SavedClock {
  v: number;
  game: 'clock';
  players: string[];
  settings: ClockSettings;
  log: Dart[];
}

/** Partie en cours telle que stockée ; `game` indique le jeu. */
export type SavedGame = SavedCricket | SavedX01 | SavedKiller | SavedClock;

/**
 * Réglages X01 mémorisés sur l'appareil : départ proposé (301, 501, 701 ou
 * libre), saisie brute du départ libre (gardée telle quelle, même invalide,
 * pour être réaffichée), entrée et sortie doubles, choisis à la préparation ;
 * et dernier mode de saisie utilisé (`input`), choisi sur l'écran de partie,
 * qui fixe le pavé affiché à l'ouverture d'une partie.
 */
export interface X01Preferences {
  preset: 301 | 501 | 701 | 'custom';
  custom: string;
  doubleIn: boolean;
  doubleOut: boolean;
  input: X01Input;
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

function isX01Input(value: unknown): value is X01Input {
  return X01_INPUTS.includes(value as X01Input);
}

/** Score de départ X01 valide : entier de `MIN_START` à `MAX_START`. */
function isStart(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= MIN_START && (value as number) <= MAX_START;
}

/** Handicaps d'une partie valides : une valeur par joueur, toutes acceptées par `isValue`. */
function isHandicapList(value: unknown, playerCount: number, isValue: (item: unknown) => boolean): value is number[] {
  return Array.isArray(value) && value.length === playerCount && value.every(isValue);
}

/**
 * Réglages d'une partie X01 à `playerCount` joueurs relus du stockage, ou `null` s'ils sont invalides.
 * Un champ `input` (mode de saisie, enregistré par les premières versions du
 * format v4) est ignoré : le mode de saisie n'est plus un réglage de partie.
 */
function readX01Settings(value: unknown, playerCount: number): X01Settings | null {
  if (typeof value !== 'object' || value === null) return null;
  const { start, doubleIn, doubleOut, starts } = value as Record<string, unknown>;
  if (!isStart(start) || typeof doubleIn !== 'boolean' || typeof doubleOut !== 'boolean') return null;
  if (starts === undefined) return { start, doubleIn, doubleOut };
  return isHandicapList(starts, playerCount, isStart) ? { start, doubleIn, doubleOut, starts } : null;
}

function isKillerLives(value: unknown): value is KillerLives {
  return value === 3 || value === 5;
}

/** Nombre de vies de départ d'un joueur valide, handicap compris : entier de 1 à 5. */
function isStartLives(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_KILLER_LIVES;
}

/** Réglages d'une partie de Killer à `playerCount` joueurs relus de `value`, ou `null` s'ils sont invalides. */
export function readKillerSettings(value: unknown, playerCount: number): KillerSettings | null {
  if (typeof value !== 'object' || value === null) return null;
  const { lives, doublesOnly, startLives } = value as Record<string, unknown>;
  if (!isKillerLives(lives) || typeof doublesOnly !== 'boolean') return null;
  if (startLives === undefined) return { lives, doublesOnly };
  return isHandicapList(startLives, playerCount, isStartLives) ? { lives, doublesOnly, startLives } : null;
}

/** Numéros d'une partie de Killer valides : un par joueur, différents, entiers de 1 à 20. */
export function isKillerNumbers(value: unknown, playerCount: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === playerCount &&
    new Set(value).size === playerCount &&
    value.every((n) => Number.isInteger(n) && n >= 1 && n <= MAX_KILLER_NUMBER)
  );
}

/** Premier numéro d'un joueur valide au Tour de l'horloge : entier de 1 à 15. */
function isClockStart(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_CLOCK_START;
}

/** Réglages d'une partie de Tour de l'horloge à `playerCount` joueurs, ou `null` s'ils sont invalides. */
function readClockSettings(value: unknown, playerCount: number): ClockSettings | null {
  if (typeof value !== 'object' || value === null) return null;
  const { fast, bull, starts } = value as Record<string, unknown>;
  if (typeof fast !== 'boolean' || typeof bull !== 'boolean') return null;
  if (starts === undefined) return { fast, bull };
  return isHandicapList(starts, playerCount, isClockStart) ? { fast, bull, starts } : null;
}

/** Nombre de touches pour fermer un numéro valide, handicap compris : entier de 2 à 5. */
function isClose(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) >= 2 && (value as number) <= 5;
}

/** Garde les entrées du journal qui sont des objets (`null`, nombres… écartés). */
function objectEntries<T>(log: unknown[]): T[] {
  return log.filter((entry): entry is T => typeof entry === 'object' && entry !== null);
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
 * Enregistre la partie de Cricket en cours en y ajoutant la version du schéma
 * et le jeu. `variant` absent → Standard.
 */
export function saveGame(game: Omit<SavedCricket, 'v' | 'game' | 'variant'> & { variant?: Variant }): void {
  const saved: SavedCricket = {
    v: SCHEMA_VERSION,
    game: 'cricket',
    players: game.players,
    log: game.log,
    numbers: game.numbers,
    variant: game.variant ?? 'standard',
    ...(game.closes && { closes: game.closes }),
  };
  writeItem(GAME_KEY, JSON.stringify(saved));
}

/**
 * Enregistre la partie X01 en cours en y ajoutant la version du schéma et le
 * jeu. Seuls les réglages de partie sont enregistrés (départ, entrée et sortie
 * double, handicaps) : le mode de saisie n'en fait pas partie.
 */
export function saveX01Game(game: Omit<SavedX01, 'v' | 'game'>): void {
  const { start, doubleIn, doubleOut, starts } = game.settings;
  const saved: SavedX01 = {
    v: SCHEMA_VERSION,
    game: 'x01',
    players: game.players,
    settings: { start, doubleIn, doubleOut, ...(starts && { starts }) },
    log: game.log,
  };
  writeItem(GAME_KEY, JSON.stringify(saved));
}

/** Enregistre la partie de Killer en cours en y ajoutant la version du schéma et le jeu. */
export function saveKillerGame(game: Omit<SavedKiller, 'v' | 'game'>): void {
  const saved: SavedKiller = {
    v: SCHEMA_VERSION,
    game: 'killer',
    players: game.players,
    numbers: game.numbers,
    settings: game.settings,
    log: game.log,
  };
  writeItem(GAME_KEY, JSON.stringify(saved));
}

/** Enregistre la partie de Tour de l'horloge en cours en y ajoutant la version du schéma et le jeu. */
export function saveClockGame({ players, settings, log }: Omit<SavedClock, 'v' | 'game'>): void {
  const saved: SavedClock = { v: SCHEMA_VERSION, game: 'clock', players, settings, log };
  writeItem(GAME_KEY, JSON.stringify(saved));
}

/**
 * Partie au format courant ({@link SCHEMA_VERSION}), ou `null` si sa version
 * ou sa structure est invalide. Sans effet sur la sauvegarde : sert à
 * {@link loadGame} et aux parties reçues par la télé.
 *
 * Une partie de Cricket à 1 joueur est toujours rendue en Standard. Les
 * entrées du journal qui ne sont pas des objets sont écartées.
 */
export function parseSavedGame(value: unknown): SavedGame | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const { v, game, players, log } = record;
  if (v !== SCHEMA_VERSION || !isStringArray(players) || !Array.isArray(log)) return null;
  if (players.length < 1 || players.length > MAX_PLAYERS) return null;
  if (game === 'x01') {
    const settings = readX01Settings(record.settings, players.length);
    return settings && { v, game, players, settings, log: objectEntries<X01Entry>(log) };
  }
  if (game === 'killer') {
    const settings = readKillerSettings(record.settings, players.length);
    const { numbers } = record;
    if (!settings || players.length < MIN_KILLER_PLAYERS || !isKillerNumbers(numbers, players.length)) return null;
    return { v, game, players, numbers, settings, log: objectEntries<KillerEntry>(log) };
  }
  if (game === 'clock') {
    const settings = readClockSettings(record.settings, players.length);
    return settings && { v, game, players, settings, log: objectEntries<Dart>(log) };
  }
  if (game !== 'cricket') return null;
  const numbers = readGameNumbers(record.numbers);
  if (!numbers || !isVariant(record.variant)) return null;
  const variant: Variant = players.length === 1 ? 'standard' : record.variant;
  const saved: SavedCricket = { v, game, players, log: objectEntries<Mark>(log), numbers, variant };
  const { closes } = record;
  if (closes === undefined) return saved;
  return isHandicapList(closes, players.length, isClose) ? { ...saved, closes } : null;
}

/**
 * Complète une sauvegarde des versions 1 à 4 pour la mettre au format courant
 * (règles dans {@link loadGame}), sans la valider ; la version courante est
 * renvoyée telle quelle. La version 4 indique déjà son jeu, qui est gardé ; les
 * précédentes ne connaissaient que le Cricket.
 */
function toCurrentFormat(record: Record<string, unknown>): Record<string, unknown> {
  const { v } = record;
  if (v === SCHEMA_VERSION) return record;
  const current: Record<string, unknown> = { ...record, v: SCHEMA_VERSION };
  if (v !== 4) current.game = 'cricket';
  if (v === 1) current.numbers = classicNumbers();
  if (v === 1 || v === 2) current.variant = 'standard';
  return current;
}

/**
 * Relit la partie sauvegardée.
 *
 * - rien de stocké, JSON illisible ou structure invalide (`players` qui n'est pas
 *   un tableau de 1 à 6 chaînes, `log` qui n'est pas un tableau) → `none` ;
 * - versions 1 à 3 (avant l'évolution 301 / 501, sans jeu) → partie de
 *   Cricket, renvoyée au format courant ;
 * - version 1 (avant l'évolution V1.4, sans numéros) → partie Classique en
 *   Standard, renvoyée au format courant, pour ne pas perdre une partie en
 *   cours à la mise à jour ;
 * - version 2 (avant l'évolution V1.5, sans variante) → partie Standard,
 *   renvoyée au format courant ;
 * - version 4 (avant l'évolution Killer) → même partie, Cricket ou X01,
 *   renvoyée au format courant ;
 * - Cricket en version 2 à 5 dont les numéros sont invalides, ou en version 3
 *   à 5 dont la variante est inconnue, ou dont les handicaps sont invalides → `none` (sauvegarde conservée) ;
 * - partie à 1 joueur → toujours Standard, même si `cutthroat` est stocké
 *   (le Cut Throat n'a pas de sens sans adversaire) ;
 * - version 4 ou 5 en X01 dont les réglages sont invalides (départ qui n'est
 *   pas un entier de 2 à 9999, entrée ou sortie double non booléenne,
 *   handicaps qui ne donnent pas un départ valide à chaque joueur), ou d'un
 *   jeu inconnu → `none` (sauvegarde conservée) ; un mode de saisie
 *   (`settings.input`) encore présent est ignoré ;
 * - Killer à 1 joueur, dont les numéros ({@link isKillerNumbers}) ou les
 *   réglages sont invalides → `none` (sauvegarde conservée) ;
 * - Tour de l'horloge dont les réglages sont invalides → `none` (sauvegarde
 *   conservée) ;
 * - autre version → `incompatible`, et la sauvegarde est effacée (l'appel
 *   suivant renvoie donc `none`).
 *
 * Les entrées du journal qui ne sont pas des objets (`null`, nombres…) sont
 * écartées ; le contenu des autres n'est pas validé : le moteur de chaque
 * jeu ignore déjà les entrées invalides en le rejouant.
 */
export function loadGame(): LoadResult {
  const data = readJson(GAME_KEY);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { status: 'none' };
  const record = data as Record<string, unknown>;
  const { v } = record;
  if (v !== 1 && v !== 2 && v !== 3 && v !== 4 && v !== SCHEMA_VERSION) {
    clearGame();
    return { status: 'incompatible' };
  }
  const game = parseSavedGame(toCurrentFormat(record));
  return game ? { status: 'ok', game } : { status: 'none' };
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

/** Jeu choisi à la préparation ; absent ou invalide → 301. */
export function loadGameKind(): GameKind {
  const data = readJson(GAME_KIND_KEY);
  return data === 'cricket' || data === 'killer' || data === 'clock' ? data : 'x01';
}

/** Mémorise le jeu choisi à la préparation (à chaque changement). */
export function saveGameKind(kind: GameKind): void {
  writeItem(GAME_KIND_KEY, JSON.stringify(kind));
}

/** Départs proposés à la préparation, dans l'ordre d'affichage. */
export const X01_PRESETS: readonly X01Preferences['preset'][] = [301, 501, 701, 'custom'];

function isX01Preset(value: unknown): value is X01Preferences['preset'] {
  return X01_PRESETS.includes(value as X01Preferences['preset']);
}

/**
 * Réglages X01 de la préparation. Absents ou illisibles → 501, départ libre
 * vide, entrée simple, sortie double, saisie par volée. Valeurs corrompues
 * nettoyées champ par champ : départ proposé inconnu → 501 ; départ libre qui
 * n'est pas une chaîne → vide ; entrée ou sortie double non booléenne → valeur
 * par défaut ; mode de saisie inconnu → par volée.
 */
export function loadX01Preferences(): X01Preferences {
  const data = readJson(X01_KEY);
  const { preset, custom, doubleIn, doubleOut, input } =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  return {
    preset: isX01Preset(preset) ? preset : 501,
    custom: typeof custom === 'string' ? custom : '',
    doubleIn: typeof doubleIn === 'boolean' ? doubleIn : false,
    doubleOut: typeof doubleOut === 'boolean' ? doubleOut : true,
    input: isX01Input(input) ? input : 'volley',
  };
}

/** Mémorise les réglages X01 de la préparation (à chaque changement). */
export function saveX01Preferences(preferences: X01Preferences): void {
  writeItem(X01_KEY, JSON.stringify(preferences));
}

/**
 * Score de départ choisi : le départ proposé, ou le départ libre s'il ne
 * contient que des chiffres et vaut un entier de 2 à 9999. Sinon `null`
 * (départ libre vide, décimal, hors bornes…) : la partie ne peut pas commencer.
 */
export function startFromPreferences(preferences: X01Preferences): number | null {
  if (preferences.preset !== 'custom') return preferences.preset;
  if (!/^[0-9]+$/.test(preferences.custom)) return null;
  const start = Number(preferences.custom);
  return isStart(start) ? start : null;
}

/**
 * Réglages du Killer de la préparation. Absents ou illisibles → 5 vies, tout
 * compte. Valeurs corrompues nettoyées champ par champ : nombre de vies autre
 * que 3 ou 5 → 5 ; `doublesOnly` non booléen → `false`.
 */
export function loadKillerSettings(): KillerSettings {
  const data = readJson(KILLER_KEY);
  const { lives, doublesOnly } =
    typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  return {
    lives: isKillerLives(lives) ? lives : 5,
    doublesOnly: typeof doublesOnly === 'boolean' ? doublesOnly : false,
  };
}

/** Mémorise les réglages du Killer de la préparation (à chaque changement). */
export function saveKillerSettings(settings: KillerSettings): void {
  writeItem(KILLER_KEY, JSON.stringify(settings));
}

/** Réglages du Tour de l'horloge de la préparation ; ce qui est absent ou invalide → règle de base (`false`). */
export function loadClockSettings(): ClockSettings {
  const data = readJson(CLOCK_KEY);
  const { fast, bull } = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  return { fast: fast === true, bull: bull === true };
}

/** Mémorise les réglages du Tour de l'horloge de la préparation (à chaque changement). */
export function saveClockSettings(settings: ClockSettings): void {
  writeItem(CLOCK_KEY, JSON.stringify(settings));
}

/** Handicaps d'un jeu : écart de chaque joueur avec le départ commun, par nom (`nameKey`). */
export type Gaps = ReadonlyMap<string, number>;

/** Handicaps mémorisés pour chaque jeu ; ils suivent les joueurs d'une partie à l'autre. */
export interface Handicaps {
  x01: Gaps;
  cricket: Gaps;
  killer: Gaps;
  clock: Gaps;
}

/** Handicaps mémorisés ; ce qui est absent ou n'est pas un entier non nul est ignoré. */
export function loadHandicaps(): Handicaps {
  const data = readJson(HANDICAPS_KEY);
  const stored = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  const read = (value: unknown): Gaps =>
    new Map(
      Object.entries(typeof value === 'object' && value !== null ? value : {}).filter(
        ([, gap]) => Number.isInteger(gap) && gap !== 0,
      ),
    );
  return {
    x01: read(stored.x01),
    cricket: read(stored.cricket),
    killer: read(stored.killer),
    clock: read(stored.clock),
  };
}

/** Mémorise les handicaps (à chaque changement). */
export function saveHandicaps({ x01, cricket, killer, clock }: Handicaps): void {
  const stored = {
    x01: Object.fromEntries(x01),
    cricket: Object.fromEntries(cricket),
    killer: Object.fromEntries(killer),
    clock: Object.fromEntries(clock),
  };
  writeItem(HANDICAPS_KEY, JSON.stringify(stored));
}

function loadString(key: string): string | null {
  const data = readJson(key);
  return typeof data === 'string' ? data : null;
}

/** Code de la télé reliée à ce téléphone, non vérifié ; null si aucune n'est enregistrée. */
export function loadTvCode(): string | null {
  return loadString(TV_CODE_KEY);
}

/** Mémorise le code de la télé reliée à ce téléphone ; null pour l'oublier. */
export function saveTvCode(code: string | null): void {
  if (code === null) removeItem(TV_CODE_KEY);
  else writeItem(TV_CODE_KEY, JSON.stringify(code));
}

/** Code que cet appareil affiche quand il sert de télé, non vérifié ; null s'il n'en a pas encore. */
export function loadTvHostCode(): string | null {
  return loadString(TV_HOST_CODE_KEY);
}

/** Mémorise le code que cet appareil affiche quand il sert de télé. */
export function saveTvHostCode(code: string): void {
  writeItem(TV_HOST_CODE_KEY, JSON.stringify(code));
}

/** Dernière animation de victoire montrée par cette télé, non vérifiée ; null si aucune. */
export function loadTvCelebration(): string | null {
  return loadString(TV_CELEBRATION_KEY);
}

/** Mémorise la dernière animation de victoire montrée par cette télé. */
export function saveTvCelebration(kind: string): void {
  writeItem(TV_CELEBRATION_KEY, JSON.stringify(kind));
}

/** Thème de Noël voulu sur ce téléphone, en période de Noël ; absent ou invalide → oui. */
export function loadNoel(): boolean {
  return readJson(NOEL_KEY) !== false;
}

/** Mémorise si le thème de Noël est voulu sur ce téléphone. */
export function saveNoel(on: boolean): void {
  writeItem(NOEL_KEY, JSON.stringify(on));
}
