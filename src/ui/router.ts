import { fr } from '../i18n/fr';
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
  // Provisoire : l'écran de partie arrive avec la tâche suivante.
  game: (root) => {
    const p = document.createElement('p');
    p.textContent = fr.gamePlaceholder;
    root.append(p);
  },
};

let current: Screen = 'home';

/** Affiche `screen` dans `#app` à la place de l'écran courant. */
export function navigate(screen: Screen): void {
  current = screen;
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) return;
  root.replaceChildren();
  screens[screen](root);
}

export function currentScreen(): Screen {
  return current;
}
