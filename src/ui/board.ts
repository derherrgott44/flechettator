import { BULL, type Target } from '../cricket/types';
import { fr } from '../i18n/fr';

/** Numéros de la cible dans l'ordre réel, dans le sens des aiguilles d'une montre à partir du haut. */
export const BOARD_ORDER: readonly Target[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Angle couvert par un secteur (degrés). */
const SECTOR_DEG = 360 / BOARD_ORDER.length;
/** Rayons dans le repère du dessin (viewBox de 320 × 320 centrée sur 0) : Bull, secteurs, numéros. */
const BULL_RADIUS = 24;
const SECTOR_INNER = 26;
const SECTOR_OUTER = 122;
const NUMBER_RADIUS = 141;

/** Point à `radius` du centre, à `deg` degrés (0 = haut, sens horaire), arrondi au centième. */
export function point(radius: number, deg: number): [number, number] {
  const rad = ((deg - 90) * Math.PI) / 180;
  const round = (v: number): number => Math.round(v * 100) / 100;
  return [round(radius * Math.cos(rad)), round(radius * Math.sin(rad))];
}

export function svgElement<K extends keyof SVGElementTagNameMap>(
  name: K,
  attributes: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  return el;
}

/** Secteur plein (sans anneaux double ni triple) du numéro placé en position `index`. */
function sectorPath(index: number): string {
  const from = index * SECTOR_DEG - SECTOR_DEG / 2;
  const to = from + SECTOR_DEG;
  const [x0, y0] = point(SECTOR_INNER, from);
  const [x1, y1] = point(SECTOR_OUTER, from);
  const [x2, y2] = point(SECTOR_OUTER, to);
  const [x3, y3] = point(SECTOR_INNER, to);
  return (
    `M${x0} ${y0}L${x1} ${y1}A${SECTOR_OUTER} ${SECTOR_OUTER} 0 0 1 ${x2} ${y2}` +
    `L${x3} ${y3}A${SECTOR_INNER} ${SECTOR_INNER} 0 0 0 ${x0} ${y0}Z`
  );
}

/**
 * Aperçu d'une cible simplifiée (évolution V1.4) : 20 secteurs pleins à leur
 * place réelle, alternativement sombres et clairs, le Bull au centre et les
 * numéros autour. Les cases de `selected` sont en rouge (secteur et numéro).
 *
 * Purement décoratif et non interactif (`aria-hidden`) : les puces de la
 * préparation portent déjà le choix et son état pour les lecteurs d'écran.
 * Chaque secteur et le Bull portent `data-target` (25 pour le Bull).
 */
export function boardPreview(selected: readonly Target[]): SVGSVGElement {
  const chosen = new Set(selected);
  const svg = svgElement('svg', { viewBox: '-160 -160 320 320', class: 'board-preview' });
  svg.setAttribute('aria-hidden', 'true');
  BOARD_ORDER.forEach((target, index) => {
    const on = chosen.has(target);
    const shade = index % 2 === 0 ? 'dark' : 'light';
    svg.append(
      svgElement('path', {
        d: sectorPath(index),
        class: `board-sector ${shade}${on ? ' on' : ''}`,
        'data-target': target,
      }),
    );
    const [x, y] = point(NUMBER_RADIUS, index * SECTOR_DEG);
    const label = svgElement('text', { x, y, class: on ? 'board-number on' : 'board-number' });
    label.textContent = String(target);
    svg.append(label);
  });
  const bullOn = chosen.has(BULL);
  svg.append(
    svgElement('circle', {
      r: BULL_RADIUS,
      class: `board-sector dark${bullOn ? ' on' : ''}`,
      'data-target': BULL,
    }),
  );
  const bullLabel = svgElement('text', { x: 0, y: 0, class: 'board-number board-bull' });
  bullLabel.textContent = fr.bull;
  svg.append(bullLabel);
  return svg;
}
