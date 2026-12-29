import { svgElement } from './board';
import { PLAYER_COLORS } from './player-colors';

/** Vert sapin du fil et des culots de la guirlande. */
const WIRE_COLOR = '#1c5a38';
/** Couleurs des ampoules : celles des quatre premiers joueurs, une par ampoule d'un feston. */
const BULB_COLORS = PLAYER_COLORS.slice(0, 4);
/** Place des ampoules sur un feston (0 à 1). */
const BULBS = [0.12, 0.37, 0.63, 0.88];
/** Place prise sous le fil par une ampoule et son halo (px). */
const BULB_DROP = 20;

/** Calque de neige : un motif de flocons, répété. */
interface SnowLayer {
  /** Taille du motif (px), nombre de flocons et leurs rayons extrêmes (px). */
  width: number;
  height: number;
  flakes: number;
  minRadius: number;
  maxRadius: number;
  /** Durée de chute d'une hauteur de motif (s). */
  fall: number;
}

/**
 * Du plus lointain (petits flocons lents) au plus proche. Des motifs de tailles
 * différentes : la répétition ne se remarque pas.
 */
const SNOW_LAYERS: readonly SnowLayer[] = [
  { width: 420, height: 640, flakes: 12, minRadius: 1.3, maxRadius: 2.1, fall: 24 },
  { width: 370, height: 600, flakes: 10, minRadius: 2.1, maxRadius: 3, fall: 17 },
  { width: 460, height: 560, flakes: 11, minRadius: 3, maxRadius: 3.9, fall: 13 },
];

/** Dessin décoratif, ignoré des lecteurs d'écran. */
function decorSvg(className: string, width: number, height: number): SVGSVGElement {
  const svg = svgElement('svg', { class: className, viewBox: `0 0 ${width} ${height}`, width, height });
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

/**
 * Guirlande de `width` px, en deux groupes d'ampoules qui s'allument tour à
 * tour (`.bulbs`, animés par `noel.css`). `swags` : nombre de festons ; `dip` :
 * creux de chacun (px). Hauteur du dessin : `dip` + 20 px.
 */
export function garland(width: number, swags: number, dip: number): SVGSVGElement {
  const svg = decorSvg('garland', width, dip + BULB_DROP);
  const swag = width / swags;
  const groups = [svgElement('g', { class: 'bulbs' }), svgElement('g', { class: 'bulbs' })];
  const sockets = svgElement('g', { fill: WIRE_COLOR });
  let wire = 'M0 0';
  for (let i = 0; i < swags; i++) {
    wire += `q${swag / 2} ${dip * 2} ${swag} 0`;
    BULBS.forEach((u, k) => {
      const index = i * BULBS.length + k;
      const cx = (i + u) * swag;
      const y = 4 * dip * u * (1 - u);
      const fill = BULB_COLORS[index % BULB_COLORS.length];
      groups[index % 2].append(
        svgElement('circle', { cx, cy: y + 8, r: 11, fill, opacity: 0.22 }),
        svgElement('ellipse', { cx, cy: y + 8, rx: 4.4, ry: 6.4, fill }),
      );
      sockets.append(svgElement('rect', { x: cx - 2.6, y: y - 1, width: 5.2, height: 4.5 }));
    });
  }
  svg.append(svgElement('path', { d: wire, fill: 'none', stroke: WIRE_COLOR, 'stroke-width': 3 }), ...groups, sockets);
  return svg;
}

/** Motif d'un calque de neige : flocons au hasard, entiers, pour se répéter sans raccord visible. */
function snowPattern({ width, height, flakes, minRadius, maxRadius }: SnowLayer): string {
  let circles = '';
  for (let i = 0; i < flakes; i++) {
    const r = minRadius + Math.random() * (maxRadius - minRadius);
    const inside = (size: number): string => (r + Math.random() * (size - 2 * r)).toFixed(1);
    circles += `<circle cx="${inside(width)}" cy="${inside(height)}" r="${r.toFixed(1)}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" fill="#fff" fill-opacity=".8">${circles}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Calques de neige qui tombent en boucle sans raccord visible, à poser dans un
 * conteneur positionné, qu'ils remplissent. Chaque calque dépasse en haut d'une
 * hauteur de motif (`--tile`) et descend d'autant : à la reprise, l'image est la
 * même. Seul leur `transform` change (`noel.css`) : rien n'est redessiné.
 */
export function snow(): HTMLElement {
  const box = document.createElement('div');
  box.className = 'snow';
  box.setAttribute('aria-hidden', 'true');
  for (const layer of SNOW_LAYERS) {
    const el = document.createElement('div');
    el.className = 'snow-layer';
    el.style.backgroundImage = snowPattern(layer);
    el.style.setProperty('--tile', `${layer.height}px`);
    el.style.setProperty('--fall', `${layer.fall}s`);
    box.append(el);
  }
  return box;
}

/** Sol enneigé, étiré sur la largeur de son conteneur et posé en bas (`noel.css`). */
export function ground(): SVGSVGElement {
  const svg = decorSvg('noel-ground', 360, 74);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.append(
    svgElement('path', { d: 'M0 40Q90 0 198 42T360 24V74H0Z', fill: '#a9bde0', opacity: 0.35 }),
    svgElement('path', { d: 'M0 62Q108 38 216 60T360 52V74H0Z', fill: '#eaf1ff' }),
  );
  return svg;
}

/** Mince liseré de neige immobile, en haut des écrans de partie du téléphone. */
export function snowEdge(): SVGSVGElement {
  const svg = decorSvg('noel-edge', 360, 7);
  svg.setAttribute('preserveAspectRatio', 'none');
  const waves = [5, 2, 6, 3, 5, 2, 4, 6, 3].map((drop) => `q-20 ${drop} -40 0`).join('');
  svg.append(svgElement('path', { d: `M0 0H360V3${waves}Z`, fill: '#eaf1ff' }));
  return svg;
}

/** Largeur visée d'un feston de la guirlande et creux de chacun (px). */
const SWAG_WIDTH = 120;
const SWAG_DIP = 20;

/** Guirlande, neige et sol sur tout l'écran, derrière le contenu (accueil et fenêtre de victoire). */
export function fullDecor(): HTMLElement {
  const decor = document.createElement('div');
  decor.className = 'noel-decor';
  decor.setAttribute('aria-hidden', 'true');
  // Festons entiers sur la largeur de l'écran, prolongés pour le cas où il serait tourné.
  const width = window.innerWidth / Math.max(1, Math.round(window.innerWidth / SWAG_WIDTH));
  const swags = Math.ceil(Math.max(window.innerWidth, window.screen.width, window.screen.height) / width);
  decor.append(snow(), ground(), garland(swags * width, swags, SWAG_DIP));
  return decor;
}

/**
 * Neige posée sur le bord haut d'une fenêtre (`.noel-panel`), à placer dans
 * celle-ci ; `...extra` : autres dessins accrochés à la fenêtre.
 */
export function panelDecor(...extra: Element[]): HTMLElement {
  const decor = document.createElement('div');
  decor.className = 'noel-panel';
  decor.setAttribute('aria-hidden', 'true');
  decor.append(snowEdge(), ...extra);
  return decor;
}

/** Bonnet posé de travers sur le logo de l'accueil, dans le repère de celui-ci (160 × 160) ; il en dépasse. */
export function hat(): SVGSVGElement {
  const svg = svgElement('svg', { class: 'noel-hat', viewBox: '0 0 160 160' });
  svg.setAttribute('aria-hidden', 'true');
  const group = svgElement('g', { transform: 'translate(52 22) rotate(-22)' });
  group.append(
    svgElement('path', {
      d: 'M-44 4C-36 -40 -8 -66 30 -56C58 -48 68 -22 66 2C56 -14 48 -20 38 -20C44 -10 44 -4 44 4Z',
      fill: '#d3122b',
    }),
    svgElement('path', { d: 'M38 -20C30 -32 16 -36 6 -34C22 -28 32 -14 34 4H44C44 -4 44 -10 38 -20Z', fill: '#9c0c20' }),
    svgElement('rect', { x: -53, y: -6, width: 106, height: 22, rx: 11, fill: '#fff' }),
    svgElement('path', { d: 'M-46 8Q0 18 46 8Q46 16 42 16H-42Q-46 16 -46 8', fill: '#cdd8ee' }),
    svgElement('circle', { cx: 66, cy: 8, r: 13, fill: '#fff' }),
  );
  svg.append(group);
  return svg;
}
