import type { Mark } from './cricket/types';

/** Version du format de sauvegarde ; à incrémenter à chaque changement incompatible. */
export const SCHEMA_VERSION = 1;

const GAME_KEY = 'flechettator.game';
const RECENT_PLAYERS_KEY = 'flechettator.recentPlayers';
const RANDOM_ORDER_KEY = 'flechettator.randomOrder';
const MAX_RECENT_PLAYERS = 10;
const MAX_PLAYERS = 4;

/** Partie en cours telle que stockée : noms des joueurs et journal des marques. */
export interface SavedGame {
  v: number;
  players: string[];
  log: Mark[];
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

/** Enregistre la partie en cours en y ajoutant la version du schéma. */
export function saveGame(game: Omit<SavedGame, 'v'>): void {
  const saved: SavedGame = { v: SCHEMA_VERSION, players: game.players, log: game.log };
  writeItem(GAME_KEY, JSON.stringify(saved));
}

/**
 * Relit la partie sauvegardée.
 *
 * - rien de stocké, JSON illisible ou structure invalide (`players` qui n'est pas
 *   un tableau de 1 à 4 chaînes, `log` qui n'est pas un tableau) → `none` ;
 * - version différente de {@link SCHEMA_VERSION} → `incompatible`, et la
 *   sauvegarde est effacée (l'appel suivant renvoie donc `none`).
 *
 * Les entrées du journal qui ne sont pas des objets (`null`, nombres…) sont
 * écartées ; le contenu des autres n'est pas validé : le moteur ignore déjà les
 * marques invalides en le rejouant.
 */
export function loadGame(): LoadResult {
  const data = readJson(GAME_KEY);
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return { status: 'none' };
  const { v, players, log } = data as Record<string, unknown>;
  if (v !== SCHEMA_VERSION) {
    clearGame();
    return { status: 'incompatible' };
  }
  if (!isStringArray(players) || !Array.isArray(log)) return { status: 'none' };
  if (players.length < 1 || players.length > MAX_PLAYERS) return { status: 'none' };
  const marks = log.filter((entry): entry is Mark => typeof entry === 'object' && entry !== null);
  return { status: 'ok', game: { v, players, log: marks } };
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
