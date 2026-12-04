import { loadGame } from '../storage';
import { render as renderGame } from './game';
import { render as renderHome } from './home';
import { render as renderSetup } from './setup';
import { render as renderX01 } from './x01-game';

export type Screen = 'home' | 'setup' | 'game';

/** Ouvre l'écran X01 si la partie sauvegardée est une partie X01, sinon l'écran Cricket. */
function renderAnyGame(root: HTMLElement): void {
  const saved = loadGame();
  if (saved.status === 'ok' && saved.game.game === 'x01') renderX01(root);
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

/** Affiche `screen` dans `#app` à la place de l'écran courant. */
export function navigate(screen: Screen): void {
  current = screen;
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) return;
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
