import { svgElement } from '../ui/board';
import { garland, ground, snow } from '../ui/noel-decor';
import { element } from './dom';

/**
 * Guirlande : festons de 160 px, six sur les 960 px de l'écran et un de plus de
 * chaque côté pour une fenêtre plus large que prévu.
 */
const GARLAND_WIDTH = 1280;
const GARLAND_SWAGS = 8;
const GARLAND_DIP = 9;

/** Couronne, dans le repère de la cible (`TARGET_SIZE`) : rayon, aiguilles et boules. */
const WREATH_RADIUS = 213;
const LEAVES = 150;
const LEAF_LENGTH = 12;
const LEAF_WIDTH = 5.5;
const LEAF_COLORS = ['#1f7a45', '#175f36', '#2c9558'];
const BALLS = 14;
const BALL_COLORS = ['#e0102a', '#ffd23f'];

/** Couleurs du papier et du ruban d'un cadeau. */
export type GiftColors = readonly [paper: string, ribbon: string];

function fill(d: string, color: string): SVGPathElement {
  return svgElement('path', { d, fill: color });
}

function line(d: string, color: string, width: number): SVGPathElement {
  return svgElement('path', {
    d,
    fill: 'none',
    stroke: color,
    'stroke-width': width,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  });
}

function disc(cx: number, cy: number, r: number, color: string): SVGCircleElement {
  return svgElement('circle', { cx, cy, r, fill: color });
}

function group(transform: string, ...content: SVGElement[]): SVGGElement {
  const el = svgElement('g', { transform });
  el.append(...content);
  return el;
}

/** Cadre décoratif de la taille de l'écran, dans le repère de 960 × 540 mis à l'échelle (`tv.css`). */
function frame(...content: Element[]): HTMLElement {
  const el = element('div', 'tv-noel', ...content);
  el.setAttribute('aria-hidden', 'true');
  return el;
}

function tvGarland(): SVGSVGElement {
  return garland(GARLAND_WIDTH, GARLAND_SWAGS, GARLAND_DIP);
}

/**
 * Décor de tous les écrans : neige, sol et guirlande, à placer derrière le
 * contenu. La classe `still` retire la neige et arrête les ampoules là où elles sont.
 */
export function noelDecor(): HTMLElement {
  return frame(snow(), ground(), tvGarland());
}

/**
 * Couronne de sapin et ses boules, à placer au début de la cible : elle suit
 * ainsi sa place et sa taille, sans compter dans ses dimensions. Toujours la
 * même : deux états de la partie se comparent sans elle.
 */
export function wreath(): SVGGElement {
  const el = svgElement('g', { class: 'tv-wreath' });
  el.append(svgElement('circle', { r: WREATH_RADIUS, fill: 'none', stroke: '#0f4a2a', 'stroke-width': 19 }));
  // Un seul tracé par teinte : bien moins d'éléments à comparer et à dessiner.
  const leaves = LEAF_COLORS.map(() => '');
  for (let i = 0; i < LEAVES; i++) {
    const angle = (i * 2.4 * Math.PI) / 180;
    const radius = WREATH_RADIUS + ((i % 3) - 1) * LEAF_WIDTH;
    const tilt = angle + Math.PI / 2 + ((i % 2 ? 38 : -38) * Math.PI) / 180;
    /** Point de l'aiguille, `along` sur sa longueur et `across` sur sa largeur. */
    const at = (along: number, across: number): string =>
      [
        radius * Math.cos(angle) + along * Math.cos(tilt) - across * Math.sin(tilt),
        radius * Math.sin(angle) + along * Math.sin(tilt) + across * Math.cos(tilt),
      ]
        .map((v) => v.toFixed(1))
        .join(' ');
    leaves[i % leaves.length] +=
      `M${at(-LEAF_LENGTH, 0)}Q${at(0, -LEAF_WIDTH)} ${at(LEAF_LENGTH, 0)}Q${at(0, LEAF_WIDTH)} ${at(-LEAF_LENGTH, 0)}`;
  }
  el.append(...leaves.map((d, i) => fill(d, LEAF_COLORS[i])));
  // Pas de boule tout en bas, contre les suggestions de finish.
  for (let i = 0; i < BALLS; i++) {
    const angle = (i * 2 * Math.PI) / BALLS;
    const [x, y] = [WREATH_RADIUS * Math.cos(angle), WREATH_RADIUS * Math.sin(angle)];
    el.append(disc(x, y, 8.4, BALL_COLORS[i % 2]), disc(x - 2.7, y - 2.9, 2.2, '#fffc'));
  }
  return el;
}

/** Neige immobile posée sur le bord haut de la grille du Cricket (placée par `tv.css`). */
export function snowcap(): SVGSVGElement {
  const svg = svgElement('svg', { class: 'tv-snowcap', viewBox: '0 0 912 16' });
  svg.setAttribute('aria-hidden', 'true');
  // Bord bas en vagues inégales, de droite à gauche.
  const waves = 'q-19 4-38 0q-19 1-38 0q-19 6-38 0q-19 2-38 0'.repeat(6);
  svg.append(fill(`M0 11Q0 0 14 0H898Q912 0 912 11${waves}Z`, '#fff'));
  return svg;
}

/** Bonnet du Père Noël, accroché au jeu choisi pendant la préparation (placé par `tv.css`). */
export function santaHat(): SVGSVGElement {
  const svg = svgElement('svg', { class: 'tv-hat', viewBox: '0 0 80 64' });
  svg.setAttribute('aria-hidden', 'true');
  svg.append(
    fill('M12 48Q16 8 46 6Q66 8 72 30Q58 24 56 30L62 48Z', '#d3122b'),
    fill('M46 6Q66 8 72 30Q58 24 56 30L62 48H50Q52 24 46 6', '#9c0c20'),
    line('M12 52H62', '#fff', 14),
    disc(71, 34, 8, '#fff'),
  );
  return svg;
}

/** Fond de l'animation du traîneau : lune, sol enneigé et guirlande arrêtée. */
export function sleighBackdrop(): HTMLElement {
  const moon = svgElement('svg', { class: 'tv-moon', viewBox: '-74 -74 148 148' });
  moon.append(
    disc(0, 0, 74, '#fff3cf'),
    disc(-25, -18, 13, '#ead9a8'),
    disc(25, 20, 19, '#ead9a8'),
    disc(12, -35, 8, '#ead9a8'),
  );
  const el = frame(moon, ground(), tvGarland());
  el.classList.add('still');
  return el;
}

/** Cadeau du chargement : centre, côté et inclinaison. */
function gift(x: number, y: number, size: number, [paper, ribbon]: GiftColors, angle: number): SVGGElement {
  return group(
    `translate(${x} ${y}) rotate(${angle}) scale(${size})`,
    fill('M-.5-.5H.5V.5H-.5Z', paper),
    line('M0-.5V.5M-.5 0H.5M0-.5q-.5-.45-.4 0M0-.5q.5-.45.4 0', ribbon, 0.13),
  );
}

/** Renne au galop ; le premier de l'attelage a le nez rouge. */
function reindeer(x: number, y: number, leader = false): SVGGElement {
  return group(
    `translate(${x} ${y})`,
    line('M-20 8L-33 18L-44 14M-14 9L-24 24L-36 26M18 7L32 15L44 8M13 9L24 23L37 22', '#7a4a28', 5),
    svgElement('ellipse', { rx: 27, ry: 12, fill: '#a4683a' }),
    fill('M-24 4Q0 17 24 4Q18 13 0 13T-24 4', '#d9ab7c'),
    fill('M14-6L27-30L39-26L27 3Z', '#a4683a'),
    fill('M26-33Q34-41 43-34L56-27Q56-20 48-21L34-22Q26-25 26-33', '#b87845'),
    disc(55, -25, leader ? 5.5 : 3, leader ? '#ff2038' : '#3a2414'),
    disc(41, -31, 1.9, '#1b110a'),
    line('M31-37L24-56M28-46L17-51M26-52L31-63M35-38L37-57M36-48L46-55', '#e8cfa4', 3),
    fill('M-26-4L-35-10L-31 0', '#f1dfc4'),
    line('M12-11L19 9', '#e0102a', 5),
  );
}

/**
 * Traîneau chargé de cadeaux, Père Noël et trois rennes, tournés vers la droite.
 * L'origine du dessin, à la hauteur des rennes, est celle que `tv.css` donne à
 * l'élément : le placer en (x, y) y met cette origine.
 */
export function sleigh(): HTMLElement {
  const svg = svgElement('svg', { viewBox: '-190 -108 540 148' });
  svg.append(
    line('M-46-8Q120 26 330-8', '#ffd23f', 2.5),
    group(
      'translate(-110 0)',
      gift(-38, -36, 30, ['#3ecf8e', '#fff'], -8),
      gift(-10, -42, 26, ['#ffb52e', '#e0102a'], 9),
      gift(-28, -62, 22, ['#4da3ff', '#ffd23f'], -4),
      // Père Noël
      fill('M12-14Q12-56 34-56T56-14Z', '#d3122b'),
      fill('M44-52Q57-44 56-14H44Z', '#9c0c20'),
      fill('M12-26H57V-18H12Z', '#17181c'),
      fill('M30-28H40V-16H30Z', '#ffd23f'),
      disc(37, -66, 13, '#f2c19c'),
      fill('M25-66Q24-42 41-40Q54-46 51-62Q44-56 38-59Q30-62 25-66', '#fff'),
      disc(50, -66, 3.5, '#e58f78'),
      fill('M22-72Q28-98 46-92L52-72Z', '#d3122b'),
      line('M46-92Q28-104 12-84', '#d3122b', 10),
      disc(10, -81, 7, '#fff'),
      line('M23.5-73.5H50.5', '#fff', 9),
      line('M38-42L64-30', '#d3122b', 10),
      disc(66, -29, 6, '#fff'),
      // Traîneau
      fill('M-64-44Q-60-20-40-20H40Q66-20 74-38Q82-52 92-42Q78 10 44 12H-34Q-62 10-64-44', '#c8102e'),
      fill('M-60-18Q-54 12-34 12H44Q64 10 78-16Q60 0 40 0H-34Q-52-2-60-18', '#8d0b1f'),
      line('M-64-44Q-60-20-40-20H40Q66-20 74-38M-34 12V25M36 12V25M-64 27H66Q92 25 90 8', '#ffd23f', 5),
    ),
    reindeer(60, 0),
    reindeer(170, -6),
    reindeer(280, -12, true),
  );
  return frame(element('div', 'tv-sleigh', svg));
}

/** Dessine sur un canvas un cadeau de `size` px de côté, centré en (x, y) et tourné de `angle` radians. */
export function drawGift(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  [paper, ribbon]: GiftColors,
  angle: number,
): void {
  const half = size / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = paper;
  ctx.fillRect(-half, -half, size, size);
  // Côté dans l'ombre.
  ctx.fillStyle = '#0002';
  ctx.fillRect(size * 0.18, -half, size * 0.32, size);
  // Ruban en croix, puis une boucle de chaque côté.
  ctx.strokeStyle = ribbon;
  ctx.lineWidth = size * 0.14;
  ctx.beginPath();
  ctx.moveTo(0, -half);
  ctx.lineTo(0, half);
  ctx.moveTo(-half, 0);
  ctx.lineTo(half, 0);
  for (const side of [-1, 1]) {
    ctx.moveTo(0, -half);
    ctx.quadraticCurveTo(side * half, -size * 0.95, side * size * 0.4, -half);
  }
  ctx.stroke();
  ctx.restore();
}
