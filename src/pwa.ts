import { registerSW } from 'virtual:pwa-register';
import { fr } from './i18n/fr';
import { currentScreen, onNavigate, type Screen } from './ui/router';

/** Événement `beforeinstallprompt` de Chrome (absent des types DOM standard). */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

let installPrompt: BeforeInstallPromptEvent | null = null;
let applyUpdate: (() => void) | null = null;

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
 * rechargement la laisse reprenable), et application automatique au prochain
 * retour sur l'accueil.
 */
export function initPwa(): void {
  const updateSW = registerSW({
    onNeedRefresh() {
      applyUpdate = () => void updateSW(true);
      if (shouldAutoApplyUpdate(currentScreen())) applyUpdate();
      else showUpdateBanner();
    },
  });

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
  button.addEventListener('click', () => applyUpdate?.());

  banner.append(text, button);
  document.body.prepend(banner);
}
