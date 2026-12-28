/**
 * Rechargement unique de la page télé, noté pour la session sous `key` : il ne
 * se répète pas s'il n'a rien réglé.
 */

/** Vrai si le rechargement est permis ; faux s'il a déjà eu lieu ou ne peut pas être noté. */
export function armReload(key: string): boolean {
  try {
    if (sessionStorage.getItem(key) !== null) return false;
    sessionStorage.setItem(key, '1');
    return true;
  } catch {
    return false;
  }
}

/** Le problème est réglé : un prochain rechargement sera de nouveau permis. */
export function disarmReload(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // sessionStorage inaccessible : rien n'y a été noté.
  }
}
