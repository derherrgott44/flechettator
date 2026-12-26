import { fr } from '../i18n/fr';
import { loadGame } from '../storage';
import { navigate } from './router';
import { createTvButton } from './tv-button';

/**
 * Écran d'accueil : nouvelle partie, reprise si une partie valide est
 * sauvegardée, liaison avec la télé, emplacement du bouton d'installation et
 * version.
 *
 * Une sauvegarde incompatible est effacée par `loadGame` ; on prévient alors
 * l'utilisateur au lieu de proposer la reprise.
 */
export function render(root: HTMLElement): void {
  const screen = document.createElement('section');
  screen.className = 'screen home';

  const logo = document.createElement('img');
  logo.className = 'logo';
  logo.src = `${import.meta.env.BASE_URL}icons/logo.svg`;
  logo.alt = '';
  logo.width = 160;
  logo.height = 160;
  const title = document.createElement('h1');
  title.textContent = fr.appName;
  screen.append(logo, title);

  const saved = loadGame();
  if (saved.status === 'incompatible') {
    const notice = document.createElement('p');
    notice.className = 'notice';
    notice.textContent = fr.incompatibleSave;
    screen.append(notice);
  }

  const actions = document.createElement('div');
  actions.className = 'actions';
  if (saved.status === 'ok') {
    actions.append(actionButton(fr.resumeGame, 'resume-game', () => navigate('game')));
  }
  actions.append(actionButton(fr.newGame, 'new-game', () => navigate('setup')), createTvButton());

  const installSlot = document.createElement('div');
  installSlot.id = 'install-slot';
  actions.append(installSlot);
  screen.append(actions);

  const version = document.createElement('footer');
  version.className = 'version';
  version.textContent = `${fr.version} ${__APP_VERSION__}`;
  screen.append(version);

  root.append(screen);
}

function actionButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `button ${className}`;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}
