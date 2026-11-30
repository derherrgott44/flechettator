import { render as renderGame } from './game';
import { render as renderHome } from './home';
import { render as renderSetup } from './setup';

export type Screen = 'home' | 'setup' | 'game';

/**
 * Rendu de chaque écran. Les appels passent par des fonctions fléchées pour
 * supporter les imports circulaires (les écrans importent `navigate`).
 */
const screens: Record<Screen, (root: HTMLElement) => void> = {
  home: (root) => renderHome(root),
  setup: (root) => renderSetup(root),
  game: (root) => renderGame(root),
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
