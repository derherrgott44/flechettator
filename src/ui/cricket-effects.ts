import { svgElement } from './board';
import { BOUNCE, animate, burst, countTo, flyText, shake } from './effects';

/** Réactions du téléphone au Cricket (versions choisies par le PO sur maquette, 29/12/2026). */

/** Nombre de marques qui ferment une case. */
const CLOSED = 3;
/** Extinction d'un numéro fermé par tous : départ, après le cachet, puis écart entre deux cases (ms). */
const DEAD_DELAY_MS = 450;
const DEAD_STEP_MS = 130;

/** Marque d'une case, dessinée : « / », « ✕ », puis « ⊗ » à partir de 3 ; `null` sans marque. */
export function markDrawing(marks: number): SVGSVGElement | null {
  if (marks <= 0) return null;
  const svg = svgElement('svg', { class: 'mark', viewBox: '0 0 24 24' });
  svg.setAttribute('aria-hidden', 'true');
  // `pathLength` : tracé animé sans mesurer chaque trait.
  const stroke = { pathLength: 1, 'stroke-dasharray': 1 };
  svg.append(svgElement('path', { d: 'M5 19 19 5', ...stroke }));
  if (marks > 1) svg.append(svgElement('path', { d: 'M5 5 19 19', ...stroke }));
  if (marks >= CLOSED) svg.append(svgElement('circle', { cx: 12, cy: 12, r: 10.4, ...stroke }));
  return svg;
}

/**
 * Marque ajoutée dans `cell`, qui en a maintenant `marks` : son trait se
 * dessine ; la 3ᵉ, qui ferme la case, s'abat comme un cachet avec des éclats à
 * la couleur `color` du joueur. Les éclats sont ajoutés à `screen`.
 */
export function drawMark(screen: HTMLElement, cell: HTMLElement, marks: number, color: string): void {
  const drawing = cell.querySelector('svg.mark');
  if (!drawing || marks > CLOSED) return;
  if (marks < CLOSED) {
    animate(drawing.lastElementChild!, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 140, { easing: 'ease-in-out' });
    return;
  }
  const stamp = animate(
    drawing,
    [
      { transform: 'scale(3.4) rotate(-18deg)', opacity: 0 },
      { transform: 'scale(0.85)', opacity: 1, offset: 0.7 },
      { transform: 'none' },
    ],
    280,
    { easing: 'ease-in' },
  );
  if (!stamp) return;
  stamp.onfinish = () => {
    if (!cell.isConnected) return;
    shake(cell, 5, 240);
    burst(screen, cell, { count: 12, colors: [color, '#fff'], reach: 62, size: 7, duration: 450 });
  };
}

/** Numéro fermé par tous : le titre de la ligne et ses cases s'éteignent un par un, de gauche à droite. */
export function turnOff(row: HTMLTableRowElement): void {
  [row.querySelector('th')!, ...row.querySelectorAll('.cell')].forEach((el, i) =>
    animate(
      el,
      [{ opacity: 1, filter: 'none' }, { opacity: 1, filter: 'brightness(1.9)', offset: 0.4 }, { opacity: 0.3, filter: 'none' }],
      320,
      { delay: DEAD_DELAY_MS + i * DEAD_STEP_MS, fill: 'backwards' },
    ),
  );
}

/**
 * Points marqués depuis `cell` : « +20 », à la couleur `color`, vole vers
 * `score`, dont le total (déjà à jour) défile alors de `from` à `to`.
 */
export function scorePoints(screen: HTMLElement, cell: HTMLElement, score: HTMLElement, from: number, to: number, color: string): void {
  // L'ancien total reste affiché jusqu'à l'arrivée des points.
  countTo(score, from, to, 300, { delay: 480 });
  flyText(screen, `+${to - from}`, color, cell, score, () =>
    animate(score, [{ transform: 'scale(1.7)', color }, { transform: 'none' }], 420, { easing: BOUNCE }),
  );
}
