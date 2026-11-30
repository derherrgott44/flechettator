const SVG_NS = 'http://www.w3.org/2000/svg';

/** Flèche courbe vers la gauche (« ↶ »), dans une grille de 24 × 24. */
const UNDO_PATH =
  'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z';

/**
 * Picto à placer devant le texte d'un bouton : `undo` (« ↶ », Corriger) ou
 * `redo` (« ↷ », Rétablir, même flèche retournée horizontalement).
 *
 * Le SVG est décoratif (`aria-hidden`) : le texte du bouton reste son nom
 * accessible. Il prend la couleur du texte (`currentColor`), donc l'apparence
 * grisée d'un bouton désactivé.
 */
export function icon(name: 'undo' | 'redo'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.setAttribute('fill', 'currentColor');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', UNDO_PATH);
  if (name === 'redo') path.setAttribute('transform', 'matrix(-1 0 0 1 24 0)');
  svg.append(path);
  return svg;
}
