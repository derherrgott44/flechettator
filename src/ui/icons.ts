const SVG_NS = 'http://www.w3.org/2000/svg';

/** Flèche courbe vers la gauche (« ↶ »), dans une grille de 24 × 24. */
const UNDO_PATH =
  'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z';

/** Fléchette en diagonale, pointe en bas à gauche, ailettes en haut à droite (24 × 24). */
const DART_PATH =
  'M2 22L6 18.9L7.3 19.5L12.6 14.2L12 12.9L15.2 9.8L22.2 6.9L22.9 6.2L20.4 3.6L17.8 1.1L17.1 1.8L14.2 8.8L11.1 12L9.8 11.4L4.5 16.7L5.1 18z';

/** Grille de 3 × 3 carrés évoquant un pavé numérique (24 × 24). */
const KEYPAD_PATH =
  'M3 3h5v5H3zM9.5 3h5v5h-5zM16 3h5v5h-5zM3 9.5h5v5H3zM9.5 9.5h5v5h-5zM16 9.5h5v5h-5zM3 16h5v5H3zM9.5 16h5v5h-5zM16 16h5v5h-5z';

/**
 * Picto à placer devant le texte d'un bouton : `undo` (« ↶ », Corriger),
 * `redo` (« ↷ », Rétablir, même flèche retournée horizontalement), `dart`
 * (fléchette, passage à la saisie fléchette par fléchette) ou `keypad` (pavé
 * numérique, passage à la saisie par volée).
 *
 * Le SVG est décoratif (`aria-hidden`) : le texte du bouton reste son nom
 * accessible. Il prend la couleur du texte (`currentColor`), donc l'apparence
 * grisée d'un bouton désactivé.
 */
export function icon(name: 'undo' | 'redo' | 'dart' | 'keypad'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', name === 'dart' ? DART_PATH : name === 'keypad' ? KEYPAD_PATH : UNDO_PATH);
  if (name === 'redo') path.setAttribute('transform', 'matrix(-1 0 0 1 24 0)');
  svg.append(path);
  return svg;
}
