import { fr } from '../i18n/fr';
import { applyNoel, isNoelOn, isNoelSeason } from '../noel';
import { loadGame, loadNoel, saveNoel } from '../storage';
import { publishGame } from '../tv/publish';
import { svgElement } from './board';
import { fullDecor, hat } from './noel-decor';
import { navigate } from './router';
import { createTvButton } from './tv-button';

/**
 * Écran d'accueil : nouvelle partie, reprise si une partie valide est
 * sauvegardée, liaison avec la télé, emplacement du bouton d'installation et
 * version. En période de Noël, s'y ajoutent le décor et le bouton qui le coupe
 * ou le remet.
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

  if (isNoelSeason()) addNoel(screen, logo);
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

/**
 * Ajoute à l'accueil le bouton « sapin » et, si le thème est actif, son décor.
 * Un appui sur le bouton coupe ou remet le thème sur place (le bouton garde
 * donc le focus), mémorise le choix et le transmet à la télé reliée.
 */
function addNoel(screen: HTMLElement, logo: HTMLElement): void {
  /** Logo coiffé, qui prend la place exacte du logo seul. */
  const logoBox = document.createElement('div');
  logoBox.className = 'noel-logo';
  let decor: HTMLElement | null = null;

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'noel-toggle';
  toggle.setAttribute('aria-label', fr.noelTheme);
  toggle.append(treeIcon());

  const show = (on: boolean): void => {
    toggle.setAttribute('aria-pressed', String(on));
    if (on === (decor !== null)) return;
    if (on) {
      decor = fullDecor();
      screen.prepend(decor);
      logo.replaceWith(logoBox);
      logoBox.replaceChildren(logo, hat());
    } else {
      decor?.remove();
      decor = null;
      logoBox.replaceWith(logo);
    }
  };
  toggle.addEventListener('click', () => {
    saveNoel(!loadNoel());
    const on = isNoelOn();
    applyNoel(on);
    show(on);
    publishGame(false);
  });

  // En premier : au clavier et au lecteur d'écran, il est en haut de l'accueil, comme à l'œil.
  screen.prepend(toggle);
  show(isNoelOn());
}

/** Sapin du bouton qui coupe ou remet le thème. */
function treeIcon(): SVGSVGElement {
  const svg = svgElement('svg', { viewBox: '-14 -18 28 30', width: 28, height: 30 });
  svg.setAttribute('aria-hidden', 'true');
  svg.append(
    svgElement('path', { d: 'M0 -14L7 -4H4L10 5H-10L-4 -4H-7Z', fill: '#35a866' }),
    svgElement('rect', { x: -2.5, y: 5, width: 5, height: 6, fill: '#8a5a35' }),
    svgElement('circle', { cy: -14, r: 2.8, fill: '#ffd23f' }),
  );
  return svg;
}
