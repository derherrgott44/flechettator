import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../src/cricket/numbers';

// Le module virtuel de vite-plugin-pwa n'existe qu'au build : on le simule et
// on garde les options passées à `registerSW` pour déclencher `onNeedRefresh`
// et `onRegisteredSW`.
type OnRegistered = (url: string, reg: ServiceWorkerRegistration | undefined) => void;
const sw = vi.hoisted(() => ({
  updateSW: vi.fn(async (_reload?: boolean) => {}),
  onNeedRefresh: undefined as (() => void) | undefined,
  onRegisteredSW: undefined as OnRegistered | undefined,
}));

vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: { onNeedRefresh?: () => void; onRegisteredSW?: OnRegistered }) => {
    sw.onNeedRefresh = options.onNeedRefresh;
    sw.onRegisteredSW = options.onRegisteredSW;
    return sw.updateSW;
  },
}));

import { fr } from '../src/i18n/fr';
import { initialScreen, initPwa, shouldAutoApplyUpdate } from '../src/pwa';
import { clearGame, saveGame } from '../src/storage';
import { currentScreen, navigate } from '../src/ui/router';

const RESUME_KEY = 'flechettator.resumeAfterUpdate';

/** Faux événement `beforeinstallprompt`, dont `prompt()` est espionné. */
function fakeInstallPrompt() {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn(async () => {});
  event.userChoice = Promise.resolve({ outcome: 'accepted' });
  return event;
}

function installButton(): HTMLButtonElement | null {
  return document.querySelector<HTMLButtonElement>('#install-slot .install-app');
}

function updateBanner(): HTMLElement | null {
  return document.querySelector<HTMLElement>('#update-banner');
}

beforeAll(() => {
  initPwa();
});

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  sw.updateSW.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (document as { visibilityState?: unknown }).visibilityState;
  delete (navigator as { onLine?: unknown }).onLine;
});

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

function setOnline(online: boolean): void {
  Object.defineProperty(navigator, 'onLine', { value: online, configurable: true });
}

/** Faux enregistrement de service worker dont `update()` est espionné. */
function fakeRegistration(update = vi.fn(async () => {})) {
  sw.onRegisteredSW!('/flechettator/sw.js', { update } as unknown as ServiceWorkerRegistration);
  return update;
}

describe('shouldAutoApplyUpdate', () => {
  it('applique la mise à jour automatiquement sur l’accueil seulement', () => {
    expect(shouldAutoApplyUpdate('home')).toBe(true);
    expect(shouldAutoApplyUpdate('setup')).toBe(false);
    expect(shouldAutoApplyUpdate('game')).toBe(false);
  });
});

describe('installation', () => {
  it('propose « Installer l’application » sur l’accueil et ouvre l’invite de Chrome', () => {
    navigate('home');
    expect(installButton()).toBeNull();

    const event = fakeInstallPrompt();
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    const button = installButton();
    expect(button?.textContent).toBe(fr.installApp);
    button!.click();
    expect(event.prompt).toHaveBeenCalledOnce();
    // L'invite ne peut servir qu'une fois.
    expect(installButton()).toBeNull();
  });

  it('réaffiche le bouton en revenant sur l’accueil, et le retire une fois installée', () => {
    window.dispatchEvent(fakeInstallPrompt());
    navigate('setup');
    navigate('home');
    expect(installButton()).not.toBeNull();

    window.dispatchEvent(new Event('appinstalled'));
    expect(installButton()).toBeNull();
    navigate('home');
    expect(installButton()).toBeNull();
  });
});

describe('mises à jour', () => {
  it('s’applique tout de suite sur l’accueil', () => {
    navigate('home');
    sw.onNeedRefresh!();
    expect(sw.updateSW).toHaveBeenCalledWith(true);
    expect(updateBanner()).toBeNull();
  });

  it('pendant une partie : bandeau seulement, mise à jour au clic', () => {
    saveGame({ players: ['Léa', 'Tom'], log: [], numbers: classicNumbers() });
    navigate('game');
    sw.onNeedRefresh!();
    expect(sw.updateSW).not.toHaveBeenCalled();

    const banner = updateBanner();
    expect(banner?.textContent).toContain(fr.updateAvailable);
    // Le bandeau survit au réaffichage de l'écran.
    navigate('game');
    const button = updateBanner()!.querySelector<HTMLButtonElement>('button');
    expect(button?.textContent).toBe(fr.updateNow);
    button!.click();
    expect(sw.updateSW).toHaveBeenCalledWith(true);
  });

  it('s’applique automatiquement au retour sur l’accueil', () => {
    navigate('setup');
    sw.onNeedRefresh!();
    expect(sw.updateSW).not.toHaveBeenCalled();
    expect(updateBanner()).not.toBeNull();

    navigate('home');
    expect(sw.updateSW).toHaveBeenCalledWith(true);
  });
});

describe('recherche de mise à jour au retour au premier plan', () => {
  it('vérifie s’il existe une nouvelle version quand l’application redevient visible', () => {
    const update = fakeRegistration();
    setOnline(true);
    setVisibility('visible');
    expect(update).toHaveBeenCalledOnce();
  });

  it('ne vérifie rien hors ligne ni quand l’application passe en arrière-plan', () => {
    const update = fakeRegistration();
    setOnline(false);
    setVisibility('visible');
    setOnline(true);
    setVisibility('hidden');
    expect(update).not.toHaveBeenCalled();
  });

  it('ignore les échecs de la vérification', async () => {
    const update = fakeRegistration(
      vi.fn(async () => {
        throw new Error('réseau');
      }),
    );
    setOnline(true);
    expect(() => setVisibility('visible')).not.toThrow();
    expect(update).toHaveBeenCalledOnce();
    // Le rejet est absorbé : pas de rejet non géré signalé par Vitest.
    await Promise.resolve();
  });

  it('ne fait rien sans enregistrement de service worker', () => {
    sw.onRegisteredSW!('/flechettator/sw.js', undefined);
    setOnline(true);
    expect(() => setVisibility('visible')).not.toThrow();
  });
});

describe('reprise de la partie après une mise à jour', () => {
  it('reprend la partie au démarrage quand la mise à jour a été acceptée en partie', () => {
    saveGame({ players: ['Léa', 'Tom'], log: [{ player: 0, target: 20 }], numbers: classicNumbers() });
    navigate('game');
    sw.onNeedRefresh!();
    updateBanner()!.querySelector<HTMLButtonElement>('button')!.click();
    expect(sw.updateSW).toHaveBeenCalledWith(true);

    // Rechargement : le démarrage rouvre la partie, une seule fois.
    expect(initialScreen()).toBe('game');
    expect(initialScreen()).toBe('home');
  });

  it('démarre sur l’accueil sans indicateur ou sans partie valide', () => {
    saveGame({ players: ['Léa'], log: [], numbers: classicNumbers() });
    expect(initialScreen()).toBe('home');

    sessionStorage.setItem(RESUME_KEY, '1');
    clearGame();
    expect(initialScreen()).toBe('home');
    expect(sessionStorage.getItem(RESUME_KEY)).toBeNull();
  });

  it('n’arme pas la reprise pour une mise à jour acceptée hors partie', () => {
    saveGame({ players: ['Léa'], log: [], numbers: classicNumbers() });
    navigate('setup');
    sw.onNeedRefresh!();
    updateBanner()!.querySelector<HTMLButtonElement>('button')!.click();
    expect(initialScreen()).toBe('home');
  });

  it('démarre sur l’accueil quand sessionStorage est inaccessible', () => {
    saveGame({ players: ['Léa'], log: [], numbers: classicNumbers() });
    navigate('game');
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('refusé', 'SecurityError');
    });
    sw.onNeedRefresh!();
    expect(() => updateBanner()!.querySelector<HTMLButtonElement>('button')!.click()).not.toThrow();
    expect(sw.updateSW).toHaveBeenCalledWith(true);
    expect(initialScreen()).toBe('home');
    expect(currentScreen()).toBe('game');
  });
});
