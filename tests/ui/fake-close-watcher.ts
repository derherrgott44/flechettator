import { vi } from 'vitest';

/** Observateurs actifs : le vrai Chrome les ferme tous d'un appui s'ils sont créés sans toucher. */
let active: FakeCloseWatcher[] = [];
let mostActive = 0;

/** `CloseWatcher` factice, absent de jsdom. */
class FakeCloseWatcher {
  onclose: (() => void) | null = null;

  constructor() {
    active.push(this);
    mostActive = Math.max(mostActive, active.length);
  }

  /** Comme le vrai : retire l'observateur sans émettre `close`. */
  destroy(): void {
    active = active.filter((watcher) => watcher !== this);
  }
}

/** Installe le faux `CloseWatcher` ; à retirer par `vi.unstubAllGlobals`. */
export function installCloseWatcher(): void {
  active = [];
  mostActive = 0;
  vi.stubGlobal('CloseWatcher', FakeCloseWatcher);
}

/** Nombre d'observateurs actifs maintenant, et au plus depuis l'installation. */
export function watcherCount(): { now: number; most: number } {
  return { now: active.length, most: mostActive };
}

/** Bouton Retour d'Android ; renvoie `false` si rien ne l'intercepte (l'application se fermerait). */
export function pressBack(): boolean {
  const closing = active;
  active = [];
  for (const watcher of closing) watcher.onclose?.();
  return closing.length > 0;
}

/** Touche Échap de Chrome : la page d'abord, puis le `CloseWatcher` si elle ne l'a pas retenue. */
export function pressEscapeKey(): void {
  const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  if ((document.activeElement ?? document.body).dispatchEvent(event)) pressBack();
}
