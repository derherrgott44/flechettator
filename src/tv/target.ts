import { BULL } from '../cricket/types';
import { BOARD_ORDER, point, svgElement } from '../ui/board';
import { finishLabel } from '../x01/finish';
import type { Dart } from '../x01/types';

/** Côté du repère de la cible, centré sur 0. */
export const TARGET_SIZE = 410;
/** Rayons de la cible, dans ce repère. */
const RADIUS = { board: 203, number: 188, double: 171, outer: 154, triple: 108, inner: 92, outerBull: 16, bull: 7 };
/** Demi-angle d'un secteur (degrés). */
const HALF_SECTOR = 9;
/** Distance au centre du numéro d'ordre d'un 25 à viser, pour ne pas cacher le bull. */
const OUTER_BULL_ORDER_RADIUS = 26;
/** Arrivée d'une fléchette : dans l'anneau du 25, à côté du bull ; sur le bord noir pour un raté. */
const OUTER_BULL_LANDING: readonly [number, number] = [8, -8];
const MISS_LANDING: readonly [number, number] = [178, 62];
/** Numéro d'ordre : largeur d'un chiffre, marge et hauteur de la pastille. */
const ORDER_CHAR = 13;
const ORDER_MARGIN = 11;
const ORDER_HEIGHT = 24;

/** Bande d'un secteur ou anneau : rayons intérieur (0 pour un disque) et extérieur. */
type Band = readonly [inner: number, outer: number];

/** Nom d'une zone (`data-zone`) : « 20 », « D20 », « T20 », « 25 » ou « Bull ». */
function zoneName(d: Dart): string {
  return finishLabel([d]);
}

/** Bandes couvertes par une zone ; un simple en a deux, de part et d'autre du triple. */
function bandsOf(d: Dart): Band[] {
  if (d.segment === BULL) return d.multiplier === 2 ? [[0, RADIUS.bull]] : [[RADIUS.bull, RADIUS.outerBull]];
  if (d.multiplier === 3) return [[RADIUS.inner, RADIUS.triple]];
  if (d.multiplier === 2) return [[RADIUS.outer, RADIUS.double]];
  return [[RADIUS.outerBull, RADIUS.inner], [RADIUS.triple, RADIUS.outer]];
}

/** Centre d'une zone de 1 à 20 ; pour un simple, celui de sa partie extérieure. */
function sectorCenter(d: Dart): [number, number] {
  const [inner, outer] = bandsOf(d).at(-1)!;
  return point((inner + outer) / 2, BOARD_ORDER.indexOf(d.segment) * 2 * HALF_SECTOR);
}

/** Point d'arrivée d'une fléchette dans le repère de la cible (centre de la zone ; bord noir pour un raté). */
export function landingPoint(dart: Dart): [number, number] {
  if (dart.segment === 0) return [...MISS_LANDING];
  if (dart.segment !== BULL) return sectorCenter(dart);
  return dart.multiplier === 2 ? [0, 0] : [...OUTER_BULL_LANDING];
}

/** Tracé d'une bande dans le secteur de `segment`, ou de l'anneau complet pour le 25 et le bull. */
export function sectorBand(segment: number, [inner, outer]: Band): string {
  if (segment === BULL) {
    // Deux cercles : avec `fill-rule: evenodd`, celui du milieu est un trou.
    const circle = (r: number): string => `M0 ${-r}A${r} ${r} 0 1 1 0 ${r}A${r} ${r} 0 1 1 0 ${-r}Z`;
    return circle(outer) + (inner > 0 ? circle(inner) : '');
  }
  const deg = BOARD_ORDER.indexOf(segment) * 2 * HALF_SECTOR;
  const at = (radius: number, side: 1 | -1): string => point(radius, deg + side * HALF_SECTOR).join(' ');
  return (
    `M${at(outer, -1)}A${outer} ${outer} 0 0 1 ${at(outer, 1)}` +
    `L${at(inner, 1)}A${inner} ${inner} 0 0 0 ${at(inner, -1)}Z`
  );
}

function zoneElement(d: Dart, className: string, bands = bandsOf(d)): SVGGElement {
  const zone = svgElement('g', { class: className });
  for (const band of bands) zone.append(svgElement('path', { d: sectorBand(d.segment, band), 'fill-rule': 'evenodd' }));
  return zone;
}

/** Teinte d'origine d'une zone : noir ou crème pour les simples, rouge ou vert pour les autres. */
function shadeOf(d: Dart): string {
  if (d.segment === BULL) return d.multiplier === 2 ? 'red' : 'green';
  const even = BOARD_ORDER.indexOf(d.segment) % 2 === 0;
  if (d.multiplier === 1) return even ? 'black' : 'cream';
  return even ? 'red' : 'green';
}

/** Les 62 zones de la cible, le bull en dernier (dessiné devant le 25). */
const ZONES: readonly Dart[] = [
  ...BOARD_ORDER.flatMap((segment) =>
    ([1, 2, 3] as const).map((multiplier): Dart => ({ kind: 'dart', segment, multiplier })),
  ),
  { kind: 'dart', segment: BULL, multiplier: 1 },
  { kind: 'dart', segment: BULL, multiplier: 2 },
];

/** Classe d'une zone touchée une, deux ou trois fois, et part de blanc ajoutée à la couleur du joueur. */
const HIT_SHADES = [
  { className: 'thrown', white: 0 },
  { className: 'thrown-twice', white: 0.45 },
  { className: 'thrown-thrice', white: 1 },
] as const;

/** Couleur `#rrggbb` éclaircie ; `white` : part de blanc, de 0 (inchangée) à 1. */
function lighter(color: string, white: number): string {
  const channels = [1, 3, 5].map((i) => {
    const channel = parseInt(color.slice(i, i + 2), 16);
    return Math.round(channel + (255 - channel) * white);
  });
  return `#${channels.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** Pastille portant le rang des fléchettes à viser dans une zone (« 1 », « 1 2 »). */
function orderBadge(d: Dart, order: string): SVGGElement {
  let position: [number, number] = [0, 0];
  if (d.segment !== BULL) {
    position = sectorCenter(d);
  } else if (d.multiplier === 1) {
    position = point(OUTER_BULL_ORDER_RADIUS, 0);
  }
  const [x, y] = position;
  const width = order.split(' ').length * ORDER_CHAR + ORDER_MARGIN;
  const badge = svgElement('g', { class: 'tv-target-badge' });
  const label = svgElement('text', { x, y, class: 'tv-target-order' });
  label.textContent = order;
  badge.append(
    svgElement('rect', {
      x: x - width / 2,
      y: y - ORDER_HEIGHT / 2,
      width,
      height: ORDER_HEIGHT,
      rx: ORDER_HEIGHT / 2,
    }),
    label,
  );
  return badge;
}

/**
 * Cible complète (simples, doubles, triples, 25 et bull) de l'écran télé.
 *
 * - `thrown` : fléchettes de la volée en cours. Leur zone prend `color`
 *   (classe `thrown`), de plus en plus clair si elle est touchée deux fois
 *   (`thrown-twice`) puis trois (`thrown-thrice`, blanc) ; un raté
 *   n'est pas dessiné.
 * - `aim` : fléchettes du finish proposé. Leur zone est jaune (classe `aim`) et
 *   porte leur rang, aussi dans `data-order` ; elle passe devant une zone déjà
 *   touchée. Un simple à viser n'allume que sa partie extérieure.
 *
 * Dès qu'une zone est marquée, le reste de la cible est assombri (classe
 * `dimmed`). Chaque zone porte `data-zone` une seule fois. Dessin décoratif
 * (`aria-hidden`).
 */
export function targetSvg({ thrown, aim, color }: {
  thrown: readonly Dart[];
  aim: readonly Dart[];
  color: string;
}): SVGSVGElement {
  const hits = new Map<string, number>();
  for (const d of thrown) if (d.segment !== 0) hits.set(zoneName(d), (hits.get(zoneName(d)) ?? 0) + 1);
  const orders = new Map<string, string>();
  aim.forEach((d, i) => {
    const known = orders.get(zoneName(d));
    orders.set(zoneName(d), known ? `${known} ${i + 1}` : String(i + 1));
  });

  const board = svgElement('g', { class: 'tv-target-board' });
  const marked = svgElement('g', {});
  const badges = svgElement('g', {});
  for (const d of ZONES) {
    const name = zoneName(d);
    const base = zoneElement(d, shadeOf(d));
    board.append(base);
    const order = orders.get(name);
    const count = hits.get(name) ?? 0;
    let zone = base;
    if (order) {
      zone = zoneElement(d, 'aim', bandsOf(d).slice(-1));
      zone.dataset.order = order;
      badges.append(orderBadge(d, order));
    } else if (count > 0) {
      const { className, white } = HIT_SHADES[Math.min(count, HIT_SHADES.length) - 1];
      zone = zoneElement(d, className);
      zone.setAttribute('fill', lighter(color, white));
    }
    zone.dataset.zone = name;
    if (zone !== base) marked.append(zone);
  }

  const aimed = new Set(aim.map((d) => d.segment));
  const numbers = BOARD_ORDER.map((segment, index) => {
    const [x, y] = point(RADIUS.number, index * 2 * HALF_SECTOR);
    const label = svgElement('text', { x, y, class: aimed.has(segment) ? 'tv-target-number on' : 'tv-target-number' });
    label.textContent = String(segment);
    return label;
  });

  const dimmed = marked.childElementCount > 0;
  const svg = svgElement('svg', { viewBox: `${-TARGET_SIZE / 2} ${-TARGET_SIZE / 2} ${TARGET_SIZE} ${TARGET_SIZE}`, class: `tv-target${dimmed ? ' dimmed' : ''}` });
  svg.setAttribute('aria-hidden', 'true');
  svg.append(svgElement('circle', { r: RADIUS.board, class: 'tv-target-back' }), board, marked, ...numbers, badges);
  return svg;
}
