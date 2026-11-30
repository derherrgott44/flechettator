/** Durée par défaut de la vibration de retour à chaque marque (ms). */
const DEFAULT_VIBRATION_MS = 30;

/** Vibration courte ; ne fait rien si le navigateur n'a pas l'API. */
export function vibrate(ms = DEFAULT_VIBRATION_MS): void {
  navigator.vibrate?.(ms);
}

let wanted = false;
let lock: WakeLockSentinel | null = null;

/**
 * Demande un verrou d'écran. API absente ou refus (batterie faible, page
 * masquée…) : rien, la partie continue sans avertissement. Le verrou déjà
 * tenu est relâché au profit du nouveau, pour ne jamais en garder deux.
 */
async function acquire(): Promise<void> {
  if (!('wakeLock' in navigator)) return;
  try {
    const sentinel = await navigator.wakeLock.request('screen');
    // `releaseScreen` a pu être appelé pendant la demande.
    if (wanted) {
      lock?.release().catch(() => {});
      lock = sentinel;
    } else {
      sentinel.release().catch(() => {});
    }
  } catch {
    // Refus du navigateur : ignoré.
  }
}

/** Le navigateur relâche le verrou quand la page est masquée : on le reprend au retour. */
function onVisibilityChange(): void {
  if (wanted && document.visibilityState === 'visible') void acquire();
}

/**
 * Maintient l'écran allumé (Wake Lock API) jusqu'à `releaseScreen`, en
 * reprenant le verrou à chaque retour de l'application au premier plan.
 * Ne rejette jamais.
 */
export async function keepScreenOn(): Promise<void> {
  if (!wanted) document.addEventListener('visibilitychange', onVisibilityChange);
  wanted = true;
  await acquire();
}

/** Relâche le verrou d'écran et cesse de le reprendre ; sans effet s'il n'est pas tenu. */
export function releaseScreen(): void {
  wanted = false;
  document.removeEventListener('visibilitychange', onVisibilityChange);
  lock?.release().catch(() => {});
  lock = null;
}
