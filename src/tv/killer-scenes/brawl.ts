import { fitText } from '../../ui/fit';
import type { Point } from '../effects';
import { boxOf, child, drawing, ease, el, mix, random, star, type Area, type SceneStage } from './stage';

/*
 * Outils communs aux deux duels dessinés image par image, « Jeu de combat » et
 * « Chevaliers » : personnages articulés, arène en gros pixels, bandeaux de vies.
 */

type Ctx = CanvasRenderingContext2D;

/** Valeur qui change au fil du temps : instants (s) et valeurs, avec un départ et une arrivée adoucis. */
export type Track = readonly (readonly [time: number, value: number])[];

/** Pose d'un personnage tourné vers la droite, pieds à (0, 0) : inclinaison, flexion, mains et pieds de devant et de derrière (px). */
export interface Pose {
  lean: number;
  dip: number;
  frontHand: Point;
  backHand: Point;
  frontFoot: Point;
  backFoot: Point;
}

/** Enchaînement d'un personnage : instant où il commence à prendre chaque pose (s). */
export type Moves<Name extends string> = readonly (readonly [time: number, pose: Name])[];

/** Contour des personnages. */
export const INK_LINE = '#150d1a';

/** Coin du décor, qui déborde de l'écran pour couvrir une fenêtre d'une autre forme, et sa taille (px). */
export const DECOR_LEFT = -240;
export const DECOR_TOP = -150;
const [DECOR_WIDTH, DECOR_HEIGHT] = [1440, 840];
/** Côté d'un gros pixel du décor (px), et léger agrandissement qui cache ses bords quand il tremble. */
const DECOR_PIXEL = 3;
const DECOR_ZOOM = 988 / 960;

/** Dernier élément de `list` déjà commencé à l'instant `t` ; le premier avant tout. */
function currentIndex(list: readonly (readonly [number, unknown])[], t: number): number {
  let i = 0;
  while (i < list.length - 1 && t >= list[i + 1][0]) i++;
  return i;
}

/** Valeur de `track` à l'instant `t`. */
export function valueAt(track: Track, t: number): number {
  const i = currentIndex(track, t);
  const [[start, value], next] = [track[i], track[i + 1]];
  return next ? mix(value, next[1], ease((t - start) / (next[0] - start))) : value;
}

/** Pose entre `from` (`k` = 0) et `to` (`k` = 1), dans un nouvel objet. */
function blend<P extends Pose>(from: P, to: P, k: number): P {
  const pose: Record<string, unknown> = {};
  for (const key of Object.keys(from) as (keyof P & string)[]) {
    const [a, b] = [from[key], to[key]] as [number | Point, number | Point];
    pose[key] =
      typeof a === 'number' ? mix(a, b as number, k) : [mix(a[0], (b as Point)[0], k), mix(a[1], (b as Point)[1], k)];
  }
  return pose as unknown as P;
}

/**
 * Pose à l'instant `t`, modifiable, et le nom de celle qu'il prend ou tient.
 * `seconds` : durée du passage de la pose précédente à la pose `name`.
 */
export function poseAt<Name extends string, P extends Pose>(
  poses: Record<Name, P>,
  moves: Moves<Name>,
  t: number,
  seconds: (name: Name) => number,
): { name: Name; pose: P } {
  const i = currentIndex(moves, t);
  const [start, name] = moves[i];
  const from = moves[Math.max(0, i - 1)][1];
  return { name, pose: blend(poses[from], poses[name], ease((t - start) / seconds(name))) };
}

/** Instant du dernier coup déjà porté à `t`, ou -1. */
export function lastHit(hits: readonly number[], t: number): number {
  return hits.reduce((last, hit) => (t >= hit ? hit : last), -1);
}

/** Coude ou genou d'un membre à deux segments de `length` px, de `from` à `to` ; `side` (1 ou -1) : sens où il plie. */
export function joint(from: Point, to: Point, length: number, side: number): Point {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const reach = Math.min(Math.hypot(dx, dy), length * 2 - 1) || 1;
  const bend = Math.sqrt(length * length - (reach * reach) / 4) * side;
  return [from[0] + dx / 2 - (dy / reach) * bend, from[1] + dy / 2 + (dx / reach) * bend];
}

/** Angle de `from` vers `to` (radians). */
export const heading = (from: Point, to: Point): number => Math.atan2(to[1] - from[1], to[0] - from[0]);

/** Décalage (px) d'un point d'étoffe ou de cheveux au vent, selon sa `phase` et son amplitude `size`. */
export type Wave = (phase: number, size: number) => number;

/** Vent à l'instant `t` (s) ; `speed` : rapidité (radians par seconde). */
export const windAt = (t: number, speed: number): Wave => (phase, size) => Math.sin(t * speed + phase) * size;

/** Dessine `part` autour de `origin`. */
export function around(ctx: Ctx, origin: Point, part: () => void): void {
  ctx.save();
  ctx.translate(origin[0], origin[1]);
  part();
  ctx.restore();
}

/** Forme pleine aux côtés droits, au contour de `outline` px (0 : sans contour). */
export function shape(ctx: Ctx, points: readonly (readonly number[])[], fill: string | CanvasGradient, outline = 4): void {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  paintPath(ctx, fill, outline);
}

/** Disque, comme {@link shape}. */
export function disc(ctx: Ctx, [x, y]: Point, radius: number, fill: string, outline = 3.5): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 7);
  paintPath(ctx, fill, outline);
}

function paintPath(ctx: Ctx, fill: string | CanvasGradient, outline: number): void {
  ctx.fillStyle = fill;
  ctx.fill();
  if (!outline) return;
  ctx.strokeStyle = INK_LINE;
  ctx.lineWidth = outline;
  ctx.stroke();
}

/**
 * Membre effilé qui passe par `points`, de rayon `radii` à chacun : contour,
 * ombre, puis couleur, plus étroite de `inset` px et décalée vers la lumière.
 */
export function limb(
  ctx: Ctx,
  points: readonly Point[],
  radii: readonly number[],
  color: string,
  shade: string,
  inset = 3,
): void {
  const pass = (fill: string, grow: number, shift: number): void => {
    ctx.fillStyle = fill;
    for (let i = 0; i < points.length - 1; i++) {
      const [[x, y], [nextX, nextY]] = [points[i], points[i + 1]];
      const across = heading(points[i], points[i + 1]) + Math.PI / 2;
      ctx.beginPath();
      ctx.arc(x + shift, y - shift, radii[i] + grow, across, across + Math.PI);
      ctx.arc(nextX + shift, nextY - shift, radii[i + 1] + grow, across + Math.PI, across);
      ctx.closePath();
      ctx.fill();
    }
  };
  pass(INK_LINE, 3.5, 0);
  pass(shade, 0, 0);
  pass(color, -inset, inset - 1);
}

/** Canvas de `width` × `height` px peint une fois pour toutes. */
export function paintedCanvas(width: number, height: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  return canvas;
}

/** Halo rond qui s'éteint vers le bord, à agrandir avec {@link drawGlow} : aucun dégradé n'est calculé en cours de route. */
export function glow(color: string): HTMLCanvasElement {
  return paintedCanvas(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, `${color}00`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
}

export function drawGlow(ctx: Ctx, halo: HTMLCanvasElement, x: number, y: number, radius: number, alpha: number): void {
  ctx.globalAlpha = alpha;
  ctx.drawImage(halo, x - radius, y - radius, radius * 2, radius * 2);
  ctx.globalAlpha = 1;
}

/** Outils de dessin d'un décor en gros pixels. */
export interface DecorPen {
  ctx: Ctx;
  rect(x: number, y: number, width: number, height: number, color: string): void;
  dot(x: number, y: number, radius: number, color: string): void;
}

/**
 * Décor fixe, peint une seule fois en gros pixels, dans le repère de l'écran ;
 * il va de `DECOR_LEFT` et `DECOR_TOP` à 1200 × 690.
 */
export function pixelDecor(draw: (pen: DecorPen) => void): HTMLCanvasElement {
  const canvas = paintedCanvas(DECOR_WIDTH / DECOR_PIXEL, DECOR_HEIGHT / DECOR_PIXEL, (ctx) => {
    ctx.scale(1 / DECOR_PIXEL, 1 / DECOR_PIXEL);
    ctx.translate(-DECOR_LEFT, -DECOR_TOP);
    draw({
      ctx,
      rect(x, y, width, height, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, width, height);
      },
      dot: (x, y, radius, color) => disc(ctx, [x, y], radius, color, 0),
    });
  });
  canvas.style.cssText =
    `position:absolute;left:${DECOR_LEFT * DECOR_ZOOM - 14}px;top:${DECOR_TOP * DECOR_ZOOM - 8}px;` +
    `width:${DECOR_WIDTH * DECOR_ZOOM}px;height:${DECOR_HEIGHT * DECOR_ZOOM}px;image-rendering:pixelated`;
  return canvas;
}

/** Ciel en huit bandes de 50 px, de haut en bas, raccordées par une trame. */
export function bandedSky({ rect }: DecorPen, colors: readonly string[]): void {
  rect(DECOR_LEFT, DECOR_TOP, DECOR_WIDTH, -DECOR_TOP, colors[0]);
  colors.forEach((color, i) => {
    rect(DECOR_LEFT, i * 50, DECOR_WIDTH, 50, color);
    if (i) for (let x = DECOR_LEFT; x < 1200; x += 12) rect(x + (i % 2) * 6, i * 50 - 6, 6, 6, color);
  });
}

/** Partie visible de la fenêtre : les 960 × 540 de l'écran, plus ses marges si elle a une autre forme. */
export function windowArea(stage: SceneStage): Area {
  const { left, top, right, height } = boxOf(stage, document.documentElement);
  // Par pas de 12 px : un nombre entier de pixels à toutes les finesses utilisées ici.
  const margin = (gap: number): number => Math.max(0, Math.ceil(gap / 12) * 12);
  const [x, y] = [margin(-left), margin(-top)];
  return { left: -x, top: -y, width: x + 960 + margin(right - 960), height: y + 540 + margin(top + height - 540) };
}

/** Arène d'un combat. */
export interface Arena {
  /** Tout ce qui apparaît, disparaît et est secoué ensemble. */
  box: HTMLElement;
  /** Contenu de `box`, décor compris, que {@link jitter} fait trembler. */
  world: HTMLElement;
}

/** Ouvre l'arène, qui apparaît en 160 ms sur le décor `decor`. */
export function openArena(stage: SceneStage, decor: HTMLCanvasElement): Arena {
  const box = el(stage, 'left:0;top:0;width:960px;height:540px');
  const world = child(box, 'left:0;top:0;width:960px;height:540px;will-change:transform');
  world.append(decor);
  stage.animate(box, [{ opacity: 0 }, { opacity: 1 }], 160);
  return { box, world };
}

/** Tremblement de l'arène à l'image en cours, d'au plus `size` px. */
export function jitter({ world }: Arena, size: number): void {
  world.style.transform = size ? `translate(${random(-size, size)}px, ${random(-size, size) * 0.6}px)` : 'none';
}

/** Public en ombres chinoises, sur la largeur de `area` ; `bounce` : fréquence et hauteur de ses sauts. */
export function drawCrowd(ctx: Ctx, area: Area, t: number, [speed, height]: Point, colors: readonly [string, string]): void {
  const first = Math.floor(area.left / 40) - 1;
  const last = Math.ceil((area.left + area.width) / 40);
  // Une seule forme par couleur, au lieu de deux ou quatre par spectateur.
  for (const row of [0, 1]) {
    ctx.beginPath();
    for (let i = first; i <= last; i++) {
      if (Math.abs(i % 2) !== row) continue;
      const x = i * 40 + (((i % 3) + 3) % 3) * 7;
      const y = 387 - row * 11 - Math.abs(Math.sin(t * speed + i * 1.7)) * height;
      ctx.moveTo(x + 15, y);
      ctx.arc(x, y, 15, 0, 7);
      ctx.rect(x - 20, y + 12, 40, 30);
      if ((i + Math.floor(t * 4)) % 5 === 0) {
        ctx.rect(x - 24, y - 24, 7, 42);
        ctx.rect(x + 17, y - 24, 7, 42);
      }
    }
    ctx.fillStyle = colors[row];
    ctx.fill();
  }
}

/** Éclat en étoile d'un coup, centré sur `at` ; `size` : 1 pour un coup ordinaire. */
export function impact(stage: SceneStage, parent: HTMLElement, [x, y]: Point, turn: number, size = 1): void {
  const layers = [[96, '#ff8a1f'], [73, '#ffd23f'], [44, '#fff']] as const;
  const markup = layers.map(([radius, color]) => `<polygon points="${star(8, radius, radius * 0.33)}" fill="${color}"/>`);
  // Dessinée à sa plus grande taille, puis réduite : elle reste nette.
  const side = 192 * 1.3 * size;
  const box = child(
    parent,
    `left:${x - side / 2}px;top:${y - side / 2}px;width:${side}px;height:${side}px`,
    drawing('-96 -96 192 192', side, side, markup.join('')),
  );
  const pose = (scale: number): Keyframe => ({ transform: `rotate(${turn}rad) scale(${scale})` });
  stage.animate(box, [pose(0.46), pose(1)], 180, { easing: 'linear' }).onfinish = () => box.remove();
}

/** Largeur des vies d'un bandeau (px), et du nom, qui s'arrête avant le milieu de l'écran. */
const LIVES_WIDTH = 280;
const HUD_NAME_WIDTH = 290;

/**
 * Bandeau d'un joueur, en haut de son côté : numéro, vies qui lui restent sur
 * celles du départ, et nom. Il entre par le bord, puis ses vies se remplissent.
 */
export function lifeBar(stage: SceneStage, player: number, isLeft: boolean): HTMLElement {
  const { name, number, color } = stage.who(player);
  const side = isLeft ? 'left' : 'right';
  const box = el(stage, `left:${isLeft ? 24 : 542}px;top:22px;width:394px;height:92px`);
  child(
    box,
    `${side}:0;top:0;width:92px;height:92px;box-sizing:border-box;background:${color};border:6px solid #fff;` +
      `text-align:center;font-weight:900;font-size:${number > 9 ? 56 : 66}px;line-height:80px;color:#15161a`,
    String(number),
  );
  child(box, `${side}:92px;top:0;width:302px;height:46px;box-sizing:border-box;background:#15161a;border:6px solid #fff`);
  const hearts = [...stage.cards[player].querySelectorAll('.tv-heart')];
  const step = LIVES_WIDTH / hearts.length;
  hearts.forEach((heart, i) => {
    const kept = !heart.classList.contains('lost');
    const cell = child(
      box,
      `${side}:${104 + i * step}px;top:11px;width:${step - 4}px;height:24px;transform-origin:${side};` +
        `background:${kept ? 'linear-gradient(#fff3a6,#ffc21f 45%,#f07d12)' : '#5a0f18'}`,
    );
    stage.animate(cell, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 110, { delay: 480 + i * 80 });
  });
  const label = child(
    box,
    `${side}:104px;top:53px;width:${HUD_NAME_WIDTH}px;text-align:${side};font-weight:900;line-height:1.1;` +
      'white-space:nowrap;text-shadow:0 4px 0 #15161a',
    name,
  );
  fitText(label, 34, 14);
  const away = isLeft ? -480 : 480;
  stage.animate(box, [{ transform: `translateX(${away}px)` }, { transform: 'none' }], 320, { delay: 150 });
  return box;
}
