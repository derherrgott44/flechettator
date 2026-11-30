import { registerSW } from 'virtual:pwa-register';
import { fr } from './i18n/fr';
import { loadGame } from './storage';
import { currentScreen, onNavigate, type Screen } from './ui/router';

/** Indicateur de session : la mise à jour a été acceptée pendant une partie. */
const RESUME_AFTER_UPDATE_KEY = 'flechettator.resumeAfterUpdate';

/** Événement `beforeinstallprompt` de Chrome (absent des types DOM standard). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let installPrompt: BeforeInstallPromptEvent | null = null;
let applyUpdate: (() => void) | null = null;
let registration: ServiceWorkerRegistration | undefined;

/**
 * Indique si une nouvelle version peut être appliquée (rechargement) sans
 * prévenir : uniquement sur l'accueil, où aucune saisie n'est en cours.
 * Ailleurs, on se contente du bandeau ; jamais de rechargement en partie.
 */
export function shouldAutoApplyUpdate(screen: Screen): boolean {
  return screen === 'home';
}

/**
 * Met en place la PWA : service worker (mises à jour en mode « prompt ») et
 * bouton d'installation de l'accueil. À appeler une seule fois, au démarrage.
 *
 * Une mise à jour détectée hors de l'accueil reste en attente : bandeau
 * « Mettre à jour » (la partie étant sauvegardée à chaque marque, le
 * rechargement la laisse reprenable, cf. {@link initialScreen}), et
 * application automatique au prochain retour sur l'accueil.
 *
 * Outre la vérification faite au chargement, une nouvelle version est
 * recherchée à chaque retour de l'application au premier plan, si le réseau
 * est disponible.
 */
export function initPwa(): void {
  const updateSW = registerSW({
    onRegisteredSW(_url, reg) {
      registration = reg;
    },
    onNeedRefresh() {
      applyUpdate = () => void updateSW(true);
      if (shouldAutoApplyUpdate(currentScreen())) applyUpdate();
      else showUpdateBanner();
    },
  });

  document.addEventListener('visibilitychange', checkForUpdate);

  window.addEventListener('beforeinstallprompt', (event) => {
    // Pas de mini-barre de Chrome : l'installation passe par notre bouton.
    event.preventDefault();
    installPrompt = event as BeforeInstallPromptEvent;
    renderInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    renderInstallButton();
  });

  onNavigate((screen) => {
    if (applyUpdate && shouldAutoApplyUpdate(screen)) applyUpdate();
    else renderInstallButton();
  });
}

/**
 * Demande au service worker de rechercher une nouvelle version quand
 * l'application revient au premier plan avec du réseau ; une version trouvée
 * passe par `onNeedRefresh`. Les échecs (réseau, serveur) sont ignorés.
 */
function checkForUpdate(): void {
  if (!registration || document.visibilityState !== 'visible' || !navigator.onLine) return;
  registration.update().catch(() => {});
}

/**
 * Écran à afficher au démarrage : la partie sauvegardée si le rechargement
 * vient d'une mise à jour acceptée pendant cette partie, l'accueil sinon.
 * L'indicateur est consommé : un rechargement suivant repart de l'accueil.
 */
export function initialScreen(): Screen {
  let resume = false;
  try {
    resume = sessionStorage.getItem(RESUME_AFTER_UPDATE_KEY) !== null;
    sessionStorage.removeItem(RESUME_AFTER_UPDATE_KEY);
  } catch {
    // sessionStorage inaccessible : démarrage normal.
  }
  return resume && loadGame().status === 'ok' ? 'game' : 'home';
}

/** Arme la reprise de la partie au rechargement ; sans effet si sessionStorage est inaccessible. */
function rememberResumeAfterUpdate(): void {
  try {
    sessionStorage.setItem(RESUME_AFTER_UPDATE_KEY, '1');
  } catch {
    // La mise à jour s'applique quand même ; la partie reste reprenable depuis l'accueil.
  }
}

/**
 * Remplit `#install-slot` (présent sur l'accueil seulement) : bouton tant que
 * Chrome permet l'installation, rien une fois l'application installée ou
 * lancée en mode application.
 */
function renderInstallButton(): void {
  const slot = document.querySelector('#install-slot');
  if (!slot) return;
  slot.replaceChildren();
  if (!installPrompt || window.matchMedia?.('(display-mode: standalone)').matches) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button install-app';
  button.textContent = fr.installApp;
  button.addEventListener('click', () => {
    // L'invite de Chrome ne peut être ouverte qu'une fois par événement.
    installPrompt?.prompt().catch(() => {});
    installPrompt = null;
    renderInstallButton();
  });
  slot.append(button);
}

/**
 * Bandeau discret en haut de page, hors de `#app` pour rester affiché d'un
 * écran à l'autre ; dans le flux (pas en surimpression) pour ne jamais
 * masquer une case ou un bouton de la partie.
 */
function showUpdateBanner(): void {
  if (document.querySelector('#update-banner')) return;

  const banner = document.createElement('div');
  banner.id = 'update-banner';
  banner.className = 'update-banner';
  banner.setAttribute('role', 'status');

  const text = document.createElement('span');
  text.textContent = fr.updateAvailable;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button update-now';
  button.textContent = fr.updateNow;
  button.addEventListener('click', () => {
    if (!applyUpdate) return;
    if (currentScreen() === 'game') rememberResumeAfterUpdate();
    applyUpdate();
  });

  banner.append(text, button);
  document.body.prepend(banner);
}
