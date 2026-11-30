import type { Mark } from './cricket/types';

/** Version du format de sauvegarde ; à incrémenter à chaque changement incompatible. */
export const SCHEMA_VERSION = 1;

const GAME_KEY = 'flechettator.game';
const RECENT_PLAYERS_KEY = 'flechettator.recentPlayers';
const MAX_RECENT_PLAYERS = 10;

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

/** Lit et décode une valeur JSON ; renvoie `undefined` si absente ou illisible. */
function readJson(key: string): unknown {
  const raw = localStorage.getItem(key);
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
  localStorage.setItem(GAME_KEY, JSON.stringify(saved));
}

/**
 * Relit la partie sauvegardée.
 *
 * - rien de stocké, JSON illisible ou structure invalide (`players` qui n'est pas
 *   un tableau de chaînes, `log` qui n'est pas un tableau) → `none` ;
 * - version différente de {@link SCHEMA_VERSION} → `incompatible`, et la
 *   sauvegarde est effacée (l'appel suivant renvoie donc `none`).
 *
 * Le contenu du journal n'est pas validé entrée par entrée : le moteur ignore
 * déjà les marques invalides en le rejouant.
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
  return { status: 'ok', game: { v, players, log: log as Mark[] } };
}

export function clearGame(): void {
  localStorage.removeItem(GAME_KEY);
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
  localStorage.setItem(RECENT_PLAYERS_KEY, JSON.stringify(merged.slice(0, MAX_RECENT_PLAYERS)));
}
