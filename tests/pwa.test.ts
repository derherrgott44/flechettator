import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Le module virtuel de vite-plugin-pwa n'existe qu'au build : on le simule et
// on garde les options passées à `registerSW` pour déclencher `onNeedRefresh`.
const sw = vi.hoisted(() => ({
  updateSW: vi.fn(async (_reload?: boolean) => {}),
  onNeedRefresh: undefined as (() => void) | undefined,
}));

vi.mock('virtual:pwa-register', () => ({
  registerSW: (options: { onNeedRefresh?: () => void }) => {
    sw.onNeedRefresh = options.onNeedRefresh;
    return sw.updateSW;
  },
}));

import { fr } from '../src/i18n/fr';
import { initPwa, shouldAutoApplyUpdate } from '../src/pwa';
import { saveGame } from '../src/storage';
import { navigate } from '../src/ui/router';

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
  document.body.innerHTML = '<main id="app"></main>';
  sw.updateSW.mockClear();
});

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
    saveGame({ players: ['Léa', 'Tom'], log: [] });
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
