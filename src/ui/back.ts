/**
 * Bouton (ou geste) Retour d'Android : par défaut, il ferme l'application. Les
 * écrans, fenêtres et messages déclarent ici ce qu'il doit faire à la place.
 *
 * L'outil est le `CloseWatcher` de Chrome, que déclenche aussi Échap sur
 * ordinateur. Un seul existe à la fois, tant qu'il y a une action : créés sans
 * toucher de l'utilisateur, plusieurs seraient fermés par un même appui.
 * L'historique du navigateur n'est pas utilisé : Chrome saute les étapes
 * ajoutées sans toucher, des appuis répétés fermeraient l'application.
 *
 * Navigateur sans `CloseWatcher` : Retour garde son effet habituel.
 */

/** `CloseWatcher` de Chrome (absent des types DOM de TypeScript), réduit à l'utile. */
interface CloseWatcher {
  onclose: (() => void) | null;
  /** Retire l'observateur, sans événement `close`. */
  destroy(): void;
}

/** Actions en place, la plus récente (celle que Retour appelle) à la fin. */
let actions: { run: () => void }[] = [];
let watcher: CloseWatcher | null = null;

/** Ajoute ce que Retour doit faire maintenant ; renvoie de quoi le retirer (appelable plusieurs fois). L'action reste en place après un appui. */
export function onBack(action: () => void): () => void {
  // Un objet par ajout : le retrait ne vise que lui, même si la fonction est ajoutée deux fois.
  const entry = { run: action };
  actions.push(entry);
  updateWatcher();
  return () => {
    actions = actions.filter((other) => other !== entry);
    updateWatcher();
  };
}

/** Oublie toutes les actions : appelée par `navigate` avant d'afficher un écran. */
export function clearBack(): void {
  actions = [];
  updateWatcher();
}

/**
 * Crée l'observateur s'il en faut un et qu'il manque, le détruit s'il ne sert
 * plus. Un `CloseWatcher` ne sert qu'une fois : il est recréé après chaque appui.
 */
function updateWatcher(): void {
  if (actions.length === 0) {
    watcher?.destroy();
    watcher = null;
    return;
  }
  const { CloseWatcher } = window as { CloseWatcher?: new () => CloseWatcher };
  if (watcher || !CloseWatcher) return;
  watcher = new CloseWatcher();
  watcher.onclose = () => {
    watcher = null;
    try {
      actions.at(-1)?.run();
    } finally {
      updateWatcher();
    }
  };
}
