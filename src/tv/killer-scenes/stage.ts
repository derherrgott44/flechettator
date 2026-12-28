import { fr } from '../../i18n/fr';
import { svgElement } from '../../ui/board';
import { fitText } from '../../ui/fit';
import { element } from '../dom';
import { boxIn, dartSvg, type Point } from '../effects';

/**
 * Scène d'une animation du Killer, fournie par la régie (src/tv/killer-show.ts).
 * Tout est dans le repère de 960 × 540 de l'écran, quelle que soit la fenêtre.
 *
 * Tout ce qui passe par elle (minuteries, animations, dessins, cœurs brisés) est
 * annulé à l'arrêt. Une animation peut changer le style en ligne des cartes, qui
 * leur est rendu ; elle ne touche ni à leurs classes, ni à leur contenu, ni à
 * leur place, et pose dans `layer` tout ce qu'elle ajoute.
 */
export interface SceneStage {
  /** Calque de l'animation, devant les cartes. */
  layer: HTMLElement;
  /** Cartes des joueurs, dans l'ordre de jeu. */
  cards: readonly HTMLElement[];
  who(player: number): { name: string; number: number; color: string };
  /** Centre de la carte, au repos. */
  mid(player: number): Point;
  /** Centre du cœur de rang `heart` (0 : le dernier à se briser), carte au repos. */
  heartAt(player: number, heart: number): Point;
  /** Appelle `run` dans `ms` millisecondes. */
  at(ms: number, run: () => void): void;
  /** Anime `el` ; par défaut, ralentit à la fin et garde la dernière image. */
  animate(el: Element, frames: Keyframe[], ms: number, options?: KeyframeAnimationOptions): Animation;
  /**
   * Dessine image par image dans un canvas posé sur ce qui est déjà dans le
   * calque, retiré après `seconds` secondes. `t` : temps réel écoulé (s) ; `dt` :
   * temps depuis l'image précédente, borné, pour les particules. `density` :
   * finesse du canvas, 1 pour des formes nettes. `parent` : élément du calque de
   * 960 × 540 qui porte le canvas et l'emmène avec lui, au lieu du calque.
   * `area` : partie de l'écran que couvre le canvas, au lieu des 960 × 540 ; plus
   * petite, elle coûte moins cher. Ce qui en sort n'est pas dessiné.
   */
  paint(
    seconds: number,
    frame: (ctx: CanvasRenderingContext2D, t: number, dt: number) => void,
    density?: number,
    parent?: HTMLElement,
    area?: Area,
  ): void;
  /**
   * Brise un à un `count` cœurs de la carte, en partant du dernier de ses `from`
   * vies ; le premier dans `startMs` ms. Près de la fin de la scène, les cœurs se
   * suivent de plus près et tombent plus vite, pour avoir disparu à temps.
   * `onBreak` : dessin à la place des deux moitiés qui tombent, au centre de
   * chaque cœur ; il doit être fini en `ms` ms.
   */
  loseHearts(
    player: number,
    from: number,
    count: number,
    startMs: number,
    onBreak?: (at: Point, ms: number) => void,
  ): void;
  /** Annule minuteries, animations et dessins, vide le calque et rend les cartes intactes. */
  stop(): void;
}

/** Rectangle dans le repère de 960 × 540 de l'écran ; il peut en dépasser. */
export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Couvre toute la fenêtre, même plus large ou plus haute que l'écran de 960 × 540. */
export const COVER = 'left:-240px;top:-150px;width:1440px;height:840px';
/** Marge de chaque côté d'un texte sur toute la largeur (px). */
const TEXT_MARGIN = 24;
/** Taille en dessous de laquelle un texte n'est plus réduit (px). */
const MIN_TEXT_PX = 14;
/** Carte de la maquette, celle d'une partie à 6 (px). */
export const CARD_WIDTH = 294;
export const CARD_HEIGHT = 210;
/** Relief noir sous un cri de bande dessinée (`text-shadow`). */
const INK = '0 7px 0 #15161a';

/** Nombre au hasard entre `a` et `b`. */
export const random = (a: number, b: number): number => a + Math.random() * (b - a);
/** Nombre entre `a` (`t` = 0) et `b` (`t` = 1). */
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Avancement `t`, borné de 0 à 1, adouci au départ et à l'arrivée. */
export const ease = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t));

/** Élément du calque, placé par `css` ; les chaînes de `content` restent du texte. */
export function el(stage: SceneStage, css: string, ...content: (Node | string)[]): HTMLElement {
  const box = element('div', '', ...content);
  box.style.cssText = css;
  stage.layer.append(box);
  return box;
}

/** Comme {@link el}, dans `parent`, un élément du calque, au lieu du calque. */
export function child(parent: HTMLElement, css: string, ...content: (Node | string)[]): HTMLElement {
  const box = element('div', '', ...content);
  box.style.cssText = `position:absolute;${css}`;
  parent.append(box);
  return box;
}

/** Dessin SVG de `width` × `height` px. `markup` est inséré tel quel : jamais de nom de joueur. */
export function drawing(viewBox: string, width: number, height: number, markup: string): SVGSVGElement {
  const image = svgElement('svg', { viewBox, width, height });
  image.style.cssText = 'display:block;overflow:visible';
  image.innerHTML = markup;
  return image;
}

/** {@link drawing} sur tout l'écran, qui peut en déborder. */
export function svg(stage: SceneStage, markup: string): HTMLElement {
  return el(stage, 'left:0;top:0', drawing('0 0 960 540', 960, 540, markup));
}

/** Tracé `d` d'un éclair en zigzag de `a` à `b` : `segments` traits, écartés d'au plus `jitter` px. */
export function bolt(a: Point, b: Point, segments: number, jitter: number): string {
  let d = `M${a}`;
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    d += `L${mix(a[0], b[0], t) + random(-jitter, jitter)} ${mix(a[1], b[1], t) + random(-jitter, jitter)}`;
  }
  return `${d}L${b}`;
}

/** Ligne brisée aux bouts et aux angles ronds, dans un canvas. */
export function strokeLine(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly number[])[],
  width: number,
  color: string,
): void {
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.stroke();
}

/**
 * Bande droite en travers d'un membre, dans un canvas : centrée sur `at`,
 * perpendiculaire à `direction`, de `length` px sur `width`.
 */
export function strokeAcross(
  ctx: CanvasRenderingContext2D,
  [x, y]: Point,
  [dx, dy]: Point,
  length: number,
  width: number,
  color: string,
): void {
  const half = length / 2 / (Math.hypot(dx, dy) || 1);
  ctx.lineCap = 'butt';
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - dy * half, y + dx * half);
  ctx.lineTo(x + dy * half, y - dx * half);
  ctx.stroke();
}

/** Points d'une étoile à `count` branches, pour `<polygon>` ; rayons des pointes et des creux. */
export function star(count: number, outer: number, inner: number): string {
  return Array.from({ length: count * 2 }, (_, i) => {
    const angle = (i * Math.PI) / count;
    const radius = i % 2 ? inner : outer;
    return `${Math.cos(angle) * radius},${Math.sin(angle) * radius}`;
  }).join(' ');
}

/** Retire `box` à la fin de `animation` : un élément éteint coûte encore à la carte graphique. */
export function removeAfter(animation: Animation, box: HTMLElement): void {
  animation.onfinish = () => box.remove();
}

/** Secoue `target` : une carte, toutes (`allCards`) ou le calque. */
export function shake(stage: SceneStage, target: Element, ms = 450, size = 12): void {
  const steps = [0, -1, 1, -0.7, 0.6, -0.3, 0];
  stage.animate(
    target,
    steps.map((step, i) => ({
      transform: `translateX(${step * size}px) rotate(${(i % 2 ? 1 : -1) * Math.abs(step) * 1.5}deg)`,
    })),
    ms,
  );
}

/** Élément qui contient toutes les cartes. */
export function allCards(stage: SceneStage): HTMLElement {
  return stage.cards[0].parentElement!;
}

/** Assombrit l'écran jusqu'à l'opacité `opacity`. */
export function dark(stage: SceneStage, opacity: number, ms = 250): HTMLElement {
  const box = el(stage, `${COVER};background:#08080b`);
  stage.animate(box, [{ opacity: 0 }, { opacity }], ms);
  return box;
}

/** Éclair de couleur sur tout l'écran. */
export function flash(stage: SceneStage, opacity = 0.9, ms = 260, color = '#fff'): void {
  const box = el(stage, `${COVER};background:${color}`);
  removeAfter(stage.animate(box, [{ opacity }, { opacity: 0 }], ms), box);
}

/** Efface `box` dans `delay` ms, à partir de l'opacité qu'il a alors. */
export function fade(stage: SceneStage, box: Element, delay: number, ms = 300): void {
  stage.at(delay, () => {
    stage.animate(box, [{ opacity: getComputedStyle(box).opacity }, { opacity: 0 }], ms);
  });
}

/** Grand texte centré sur l'écran, réduit s'il est trop long ; `top` : haut du texte. */
export function big(stage: SceneStage, text: string, size: number, top: number, color = '#fff'): HTMLElement {
  const box = el(
    stage,
    `left:${TEXT_MARGIN}px;top:${top}px;width:${960 - 2 * TEXT_MARGIN}px;text-align:center;font-weight:900;` +
      `font-size:${size}px;line-height:1;white-space:nowrap;color:${color}`,
    text,
  );
  fitText(box, size, MIN_TEXT_PX);
  return box;
}

/** Fait surgir `box`, d'abord `from` fois trop grand. */
export function pop(stage: SceneStage, box: Element, ms = 350, from = 3): void {
  stage.animate(
    box,
    [
      { transform: `scale(${from})`, opacity: 0 },
      { transform: 'scale(.94)', opacity: 1, offset: 0.7 },
      { transform: 'scale(1)', opacity: 1 },
    ],
    ms,
  );
}

/** Grand texte qui surgit, puis s'efface dans `ms` ms. */
export function say(stage: SceneStage, text: string, size: number, top: number, color: string, ms: number): HTMLElement {
  const box = big(stage, text, size, top, color);
  pop(stage, box, 280, 2);
  fade(stage, box, ms, 220);
  return box;
}

/**
 * Cri de bande dessinée, au relief noir, centré dans la largeur donnée par `css`
 * (place, largeur et couleur) : il surgit en `popMs` ms, d'abord `from` fois trop
 * grand, puis s'efface dans `ms` ms.
 */
export function cry(stage: SceneStage, text: string, size: number, css: string, ms: number, popMs = 280, from = 2): void {
  const box = el(
    stage,
    `text-align:center;font-weight:900;font-size:${size}px;line-height:1;white-space:nowrap;text-shadow:${INK};${css}`,
    text,
  );
  pop(stage, box, popMs, from);
  fade(stage, box, ms, 220);
}

/** `count` éclats qui partent de `at`, jusqu'à `distance` px environ. */
export function burst(
  stage: SceneStage,
  [x, y]: Point,
  color: string,
  { count = 12, distance = 90, ms = 600, size = 12 } = {},
): void {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * 2 * Math.PI + random(-0.2, 0.2);
    const reach = distance * random(0.6, 1.2);
    const bit = el(
      stage,
      `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;` +
        `background:${color};border-radius:${i % 2 ? '50%' : '2px'}`,
    );
    const end = `translate(${Math.cos(angle) * reach}px, ${Math.sin(angle) * reach + 30}px)`;
    removeAfter(
      stage.animate(
        bit,
        [
          { transform: 'none', opacity: 1 },
          { transform: `${end} scale(.2) rotate(${random(90, 360)}deg)`, opacity: 0 },
        ],
        ms * random(0.7, 1.1),
      ),
      bit,
    );
  }
}

/** Onde qui s'élargit autour de `at`, jusqu'à `radius`. */
export function ring(stage: SceneStage, [x, y]: Point, color: string, radius = 150, ms = 500): void {
  const box = el(
    stage,
    `left:${x - radius}px;top:${y - radius}px;width:${2 * radius}px;height:${2 * radius}px;` +
      `border:8px solid ${color};border-radius:50%`,
  );
  const frames = [
    { transform: 'scale(.1)', opacity: 1 },
    { transform: 'scale(1)', opacity: 0 },
  ];
  removeAfter(stage.animate(box, frames, ms), box);
}

/** Gerbe d'étincelles qui retombent, pendant `seconds` s ; `speed` en px/s. */
export function sparks(stage: SceneStage, [x, y]: Point, count = 60, seconds = 0.9, speed = 620): void {
  const bits = Array.from({ length: count }, () => {
    const angle = random(0, 2 * Math.PI);
    const v = speed * random(0.2, 1);
    return {
      x,
      y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 120,
      life: random(0.35, 1) * seconds,
      width: random(1.5, 4),
    };
  });
  stage.paint(
    seconds,
    (ctx, t, dt) => {
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const bit of bits) {
        if (t > bit.life) continue;
        bit.vy += 1100 * dt;
        bit.x += bit.vx * dt;
        bit.y += bit.vy * dt;
        const age = t / bit.life;
        ctx.globalAlpha = 1 - age;
        ctx.strokeStyle = age < 0.35 ? '#fff6cf' : age < 0.7 ? '#ffc23a' : '#ff6a14';
        ctx.lineWidth = bit.width;
        ctx.beginPath();
        ctx.moveTo(bit.x, bit.y);
        ctx.lineTo(bit.x - bit.vx * 0.035, bit.y - bit.vy * 0.035);
        ctx.stroke();
      }
    },
    0.6,
  );
}

/** Fléchette qui file de `from` à `to`, la pointe en avant. */
export function flyDart(stage: SceneStage, color: string, from: Point, to: Point, ms = 420): HTMLElement {
  const angle = (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI + 180;
  const drawing = dartSvg(color);
  drawing.style.cssText = 'position:absolute;left:0;top:-25.5px;width:190px;height:51px;overflow:visible';
  const box = el(stage, 'left:0;top:0;width:0;height:0', drawing);
  const pose = ([x, y]: Point, scale: number) => ({
    transform: `translate(${x}px, ${y}px) rotate(${angle}deg) scale(${scale})`,
  });
  stage.animate(box, [pose(from, 1.5), pose(to, 1)], ms, { easing: 'cubic-bezier(.5,0,1,.7)' });
  return box;
}

/** Place d'un élément des cartes. À mesurer au début : une carte qui bouge n'est plus à sa place. */
export function boxOf(stage: SceneStage, target: Element): ReturnType<typeof boxIn> {
  return boxIn(stage.layer, target);
}

/** Taille d'une carte par rapport à celle de la maquette : 1, sauf à 2 joueurs (environ 1,5). */
export function cardScale(stage: SceneStage, player: number): number {
  const { width, height } = boxOf(stage, stage.cards[player]);
  return Math.min(width / CARD_WIDTH, height / CARD_HEIGHT) || 1;
}

/**
 * Copie d'une carte au format de 6 joueurs, quel que soit leur nombre, posée
 * dans `parent` : un personnage dessiné autour d'elle garde ses proportions.
 * Sans les fléchettes restantes, qui se mêleraient à ses bras.
 */
export function smallCard(stage: SceneStage, player: number, parent: HTMLElement, css: string): HTMLElement {
  const copy = stage.cards[player].cloneNode(true) as HTMLElement;
  const name = copy.querySelector<HTMLElement>('.tv-name')!;
  copy.style.height = '100%';
  copy.querySelector<HTMLElement>('.tv-card-darts')!.hidden = true;
  const box = child(parent, `display:block;width:${CARD_WIDTH}px;height:${CARD_HEIGHT}px;border-radius:14px;${css}`, copy);
  box.className = 'tv-killer count-6';
  // Le nom était réduit à la largeur de la vraie carte.
  name.style.fontSize = '';
  fitText(name, parseFloat(getComputedStyle(name).fontSize), MIN_TEXT_PX);
  return box;
}

/**
 * Copie, dans le calque et exactement à sa place, de la carte d'un joueur qui
 * vient de tomber à 0 vie, telle qu'avant son « K.O. » : cœurs vides, étiquette
 * d'un Killer. L'élimination joue avec cette copie, la vraie carte étant déjà
 * « K.O. » dessous. Celle d'un joueur encore en vie est identique à sa carte.
 */
export function standingCopy(stage: SceneStage, player: number): HTMLElement {
  const card = stage.cards[player];
  const { left, top, width, height } = boxOf(stage, card);
  const copy = card.cloneNode(true) as HTMLElement;
  copy.classList.remove('out');
  copy.style.position = 'absolute';
  copy.style.width = '100%';
  copy.style.height = '100%';
  const show = (selector: string, visible: boolean): void => {
    copy.querySelector<HTMLElement>(selector)!.hidden = !visible;
  };
  show('.tv-ko', false);
  show('.tv-hearts', true);
  show('.tv-card-sign', card.classList.contains('killer'));
  const box = el(stage, `display:block;left:${left}px;top:${top}px;width:${width}px;height:${height}px`, copy);
  // Tailles des cartes, qui dépendent du nombre de joueurs.
  box.className = allCards(stage).className;
  return box;
}

/** Durée de {@link knockOut} (ms), comprise dans celle de l'élimination. */
export const KNOCK_OUT_MS = 1500;

/** Fin commune à toutes les éliminations : écran sombre, nom du joueur, puis « K.O. » tamponné en grand. */
export function knockOut(stage: SceneStage, player: number): void {
  const { name, color } = stage.who(player);
  const night = dark(stage, 0.86, 140);
  const title = big(stage, name, 76, 112, color);
  pop(stage, title, 240, 1.4);
  const stamp = el(
    stage,
    'left:220px;top:208px;width:520px;height:230px;border:14px solid #ff3b47;border-radius:22px;' +
      'color:#ff3b47;font-weight:900;font-size:210px;line-height:200px;text-align:center;white-space:nowrap',
    fr.knockedOut,
  );
  stage.animate(
    stamp,
    [
      { transform: 'scale(3) rotate(8deg)', opacity: 0 },
      { transform: 'scale(.95) rotate(-5deg)', opacity: 1, offset: 0.75 },
      { transform: 'rotate(-5deg)', opacity: 1 },
    ],
    260,
    { delay: 180, easing: 'ease-in' },
  );
  stage.at(400, () => shake(stage, night, 220, 9));
  // Effacé juste avant la fin : l'écran suivant arrive sans saut.
  for (const box of [night, title, stamp]) fade(stage, box, KNOCK_OUT_MS - 240, 220);
}
