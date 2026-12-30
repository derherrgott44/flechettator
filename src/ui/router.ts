import { loadGame } from '../storage';
import { clearBack } from './back';
import { render as renderGame } from './game';
import { render as renderHome } from './home';
import { render as renderKiller } from './killer-game';
import { render as renderSetup } from './setup';
import { render as renderX01 } from './x01-game';

export type Screen = 'home' | 'setup' | 'game';

/** Charge l'écran du Tour de l'horloge, à part pour alléger l'ouverture de l'application. */
export const loadClock = () => import('./clock-game');

/** Écran du Tour de l'horloge, une fois chargé et si on l'attend toujours ; introuvable → accueil, partie gardée. */
async function renderClock(root: HTMLElement): Promise<void> {
  const clock = await loadClock().catch(() => null);
  if (current !== 'game' || root.childElementCount > 0) return;
  if (clock) clock.render(root);
  else navigate('home');
}

/** Ouvre l'écran du jeu de la partie sauvegardée ; à défaut celui du Cricket, qui renvoie à l'accueil sans partie. */
function renderAnyGame(root: HTMLElement): void {
  const saved = loadGame();
  const game = saved.status === 'ok' ? saved.game.game : null;
  if (game === 'x01') renderX01(root);
  else if (game === 'killer') renderKiller(root);
  else if (game === 'clock') void renderClock(root);
  else renderGame(root);
}

/**
 * Rendu de chaque écran. Les appels passent par des fonctions fléchées pour
 * supporter les imports circulaires (les écrans importent `navigate`).
 */
const screens: Record<Screen, (root: HTMLElement) => void> = {
  home: (root) => renderHome(root),
  setup: (root) => renderSetup(root),
  game: (root) => renderAnyGame(root),
};

let current: Screen = 'home';
const listeners: ((screen: Screen) => void)[] = [];

/**
 * Affiche `screen` dans `#app` à la place de l'écran courant. Retour (voir
 * `onBack`) repart de zéro : chaque écran déclare le sien pendant son rendu,
 * l'accueil n'en a pas et laisse l'application se fermer.
 */
export function navigate(screen: Screen): void {
  current = screen;
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) return;
  clearBack();
  root.replaceChildren();
  screens[screen](root);
  for (const listener of listeners) listener(screen);
}

/** Appelle `listener` après chaque affichage d'écran, une fois son rendu terminé. */
export function onNavigate(listener: (screen: Screen) => void): void {
  listeners.push(listener);
}

export function currentScreen(): Screen {
  return current;
}
