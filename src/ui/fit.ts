/** Taille de police maximale d'un nom de joueur dans l'en-tête de la grille (px). */
export const NAME_FONT_MAX = 20;
/** Taille minimale : en dessous, un nom n'est plus lisible à 1-2 m de la cible (px). */
export const NAME_FONT_MIN = 11;

/**
 * Réduit la police de `el` pixel par pixel, de `maxPx` à `minPx`, jusqu'à ce
 * que son texte tienne sur une seule ligne dans la largeur disponible.
 *
 * L'élément doit déjà être dans le document (sinon ses largeurs valent 0 et la
 * taille maximale est conservée). Si le texte ne tient pas à `minPx`, la taille
 * reste à `minPx` et la fin du texte est coupée par « … » via le CSS
 * (`text-overflow: ellipsis`).
 */
export function fitText(el: HTMLElement, maxPx = NAME_FONT_MAX, minPx = NAME_FONT_MIN): void {
  for (let size = maxPx; size >= minPx; size--) {
    el.style.fontSize = `${size}px`;
    if (el.scrollWidth <= el.clientWidth) return;
  }
}
