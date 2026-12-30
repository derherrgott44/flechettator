import { isDeadTarget } from '../cricket/engine';
import type { GameState, Mark } from '../cricket/types';
import { fr } from '../i18n/fr';
import { svgElement } from '../ui/board';
import type { Dart } from '../x01/types';
import { element } from './dom';
import { TARGET_SIZE, landingPoint } from './target';

/** Point du repère de 960 × 540 de l'écran. */
export type Point = [x: number, y: number];

/** Largeur de ce repère (px), celle de `.tv-stage` et de `.tv-effects`. */
const DESIGN_WIDTH = 960;

/** Vol d'une fléchette, puis temps où la dernière de la volée reste plantée (ms). */
const FLIGHT_MS = 330;
const HOLD_MS = 500;
/** Vibration de la fléchette plantée, puis attente et durée de son effacement (ms). */
const WOBBLE_MS = 320;
const FADE_DELAY_MS = 450;
const FADE_MS = 250;
/** Rebond et chute d'un raté (ms). */
const FALL_MS = 650;
/** Inclinaison de la fléchette plantée (degrés) ; oscillations de sa vibration. */
const DART_TILT = 38;
const WOBBLE = [0, 5, -3.5, 2, -1, 0];
/** Fléchette dessinée à sa taille plantée, agrandie de ce facteur au départ du vol. */
const START_SCALE = 4;
/** Départ du vol, par rapport à l'arrivée (px). */
const START_X = 403;
const START_Y = 297;

/** « Ho ho ho ! » d'une fléchette dans le bull, avec le thème de Noël (ms). */
const HO_MS = 1200;

/** Défilement d'un score (ms). */
const COUNT_MS = 380;

/** Case touchée : lueur, tracé d'un trait, tracé du cercle qui ferme le numéro (ms). */
const FLASH_MS = 700;
const TRACE_MS = 520;
const TRACE_CLOSING_MS = 750;
/** Part du tracé après laquelle le trait, complet, revient à sa couleur normale. */
const TRACE_DRAWN = 0.55;
/** Numéro fermé : onde, puis attente et durée du battement des marques (ms). */
const WAVE_MS = 650;
const PULSE_DELAY_MS = 250;
const PULSE_MS = 400;
/** Points gagnés, en vol vers le score (ms). */
const GAIN_MS = 750;
/** Arrivée des points, avant le bord droit du score (px). */
const GAIN_END_INSET = 40;
/** Colonne fermée par tous : décalage d'une case à la suivante, durée de l'extinction (ms). */
const DIM_STEP_MS = 90;
const DIM_MS = 600;
/** Rayons des ondes (px) : impact d'une fléchette, fermeture d'un numéro. */
const IMPACT_RADIUS = 42;
const CLOSING_RADIUS = 85;

/** Vrai si les effets sont possibles : animations ni réduites par l'utilisateur, ni absentes du navigateur. */
export function canAnimate(): boolean {
  return (
    typeof Element.prototype.animate === 'function' &&
    !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Régie d'un effet : calque posé dans `container`, animations, défilements et
 * attentes en cours. Dès que plus rien ne tourne, tout ce qui a été ajouté est
 * retiré, puis `onEnd` est appelée une seule fois.
 */
function direct(container: HTMLElement, onEnd: () => void) {
  const layer = element('div', 'tv-effects');
  layer.setAttribute('aria-hidden', 'true');
  container.append(layer);
  /** De quoi arrêter chaque chose en cours. */
  const running = new Set<() => void>();
  const added: Element[] = [layer];

  /** Arrêt immédiat, sans appel à `onEnd` ; sans effet une fois tout fini. */
  const stop = (): void => {
    const cancels = [...running];
    running.clear();
    for (const cancel of cancels) cancel();
    for (const el of added.splice(0)) el.remove();
  };
  const finish = (): void => {
    stop();
    onEnd();
  };
  /** Suit une chose en cours ; renvoie de quoi signaler sa fin naturelle. */
  const track = (cancel: () => void): (() => void) => {
    running.add(cancel);
    return () => {
      if (running.delete(cancel) && running.size === 0) finish();
    };
  };

  return {
    layer,
    stop,
    finish,

    /** Ajoute un élément temporaire et décoratif, dans le calque par défaut. */
    add(el: HTMLElement, parent: Element = layer): HTMLElement {
      el.setAttribute('aria-hidden', 'true');
      parent.append(el);
      added.push(el);
      return el;
    },

    /** Anime `el` ; `then` est appelée à la fin, pas en cas d'arrêt. */
    animate(el: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions, then?: () => void): void {
      const animation = el.animate(keyframes, options);
      const done = track(() => animation.cancel());
      animation.onfinish = () => {
        then?.();
        done();
      };
    },

    wait(ms: number, then: () => void): void {
      const timer = setTimeout(() => {
        then();
        done();
      }, ms);
      const done = track(() => clearTimeout(timer));
    },

    /**
     * Ramène un score à `from` et renvoie de quoi le faire défiler jusqu'à
     * `to`. D'ici la fin, l'effet reste en cours ; un arrêt, même avant le
     * défilement, écrit `to`. Un nombre plus long que `to`, dont la place est
     * ajustée à `to`, est ramené au plus grand qui y tient (110 → 60 défile
     * depuis 99).
     */
    count(el: HTMLElement, from: number, to: number): () => void {
      if (from === to) return () => {};
      const first = Math.min(from, Math.max(to, 10 ** String(to).length - 1));
      let start: number | undefined;
      let request = 0;
      const write = (value: number): void => {
        const text = String(value);
        if (el.textContent !== text) el.textContent = text;
      };
      const done = track(() => {
        cancelAnimationFrame(request);
        write(to);
      });
      const frame = (now: number): void => {
        start ??= now;
        const progress = Math.min(1, (now - start) / COUNT_MS);
        write(Math.round(first + (to - first) * progress));
        if (progress < 1) request = requestAnimationFrame(frame);
        else done();
      };
      write(first);
      return () => (request = requestAnimationFrame(frame));
    },
  };
}

type Director = ReturnType<typeof direct>;

/** Place de `el` dans le repère de `frame`, un cadre de 960 × 540 mis à l'échelle de la fenêtre. */
export function boxIn(frame: Element, el: Element) {
  const origin = frame.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  const scale = origin.width / DESIGN_WIDTH || 1;
  const width = box.width / scale;
  const height = box.height / scale;
  const left = (box.left - origin.left) / scale;
  const top = (box.top - origin.top) / scale;
  return { left, top, width, height, right: left + width, centerX: left + width / 2, centerY: top + height / 2 };
}

/** Point où arrive `dart` sur la cible `target`, dans le repère de `stage`. */
export function landingSpot(stage: Element, target: Element, dart: Dart): Point {
  const { width, height, centerX, centerY } = boxIn(stage, target);
  const scale = Math.min(width, height) / TARGET_SIZE;
  const [x, y] = landingPoint(dart);
  return [centerX + x * scale, centerY + y * scale];
}

/** Onde qui part de `at` et s'élargit jusqu'à `radius`. */
function ring(fx: Director, [x, y]: Point, radius: number, color: string, duration: number): void {
  const el = fx.add(element('div', 'tv-ring'));
  Object.assign(el.style, {
    left: `${x - radius}px`,
    top: `${y - radius}px`,
    width: `${2 * radius}px`,
    height: `${2 * radius}px`,
    borderColor: color,
  });
  fx.animate(
    el,
    [
      { transform: 'scale(0.15)', opacity: 1 },
      { transform: 'scale(1)', opacity: 0 },
    ],
    { duration, easing: 'ease-out', fill: 'forwards' },
  );
}

/** Fléchette aux couleurs du joueur, la pointe à l'origine du repère du dessin. */
export function dartSvg(color: string): SVGSVGElement {
  const svg = svgElement('svg', { viewBox: '0 -20 150 40' });
  svg.append(
    svgElement('path', { d: 'M0 0L44-1.8V1.8Z', fill: '#e4e7ec' }),
    svgElement('rect', { x: 42, y: -5, width: 46, height: 10, rx: 3, fill: '#a4a8b0', stroke: '#15161a' }),
    svgElement('path', { d: 'M52-5V5M60-5V5M68-5V5M76-5V5', stroke: '#6d717a', 'stroke-width': 2 }),
    svgElement('rect', { x: 88, y: -2, width: 28, height: 4, fill: '#15161a', stroke: '#6d717a', 'stroke-width': 0.6 }),
    svgElement('path', { d: 'M106 0L120-16H150L142 0L150 16H120Z', fill: color, stroke: '#15161a', 'stroke-width': 1.5 }),
  );
  return svg;
}

/** Fléchette de 301 / 501 à montrer. */
export interface DartThrow {
  dart: Dart;
  /** Couleur du joueur. */
  color: string;
  /** Point d'arrivée, dans le repère de l'écran. */
  at: Point;
  /** Score avant et après la fléchette. */
  from: number;
  to: number;
  /** Dernière fléchette de la volée ou de la partie : l'effet finit une demi-seconde après l'impact. */
  last: boolean;
  /** Fléchette fêtée d'un « Ho ho ho ! » à l'impact (thème de Noël). */
  ho?: boolean;
  /** Temps laissé à la fléchette plantée avant de montrer le nouvel état (ms) ; aucun par défaut. */
  settle?: number;
  /** Appelée à l'impact, quand `settle` retarde le nouvel état. */
  onLand?(): void;
  /** Montre le nouvel état (zone allumée, score, finishes) et renvoie l'élément du score. */
  onImpact(): HTMLElement;
  onEnd(): void;
}

/**
 * Une fléchette arrive en vol, se plante et vibre ; le nouvel état s'affiche à
 * l'impact, ou `settle` ms plus tard, et le score défile, puis elle s'efface. Un raté rebondit et tombe.
 * « Ho ho ho ! » s'efface de lui-même, ou avec l'effet si celui-ci finit avant.
 * Renvoie l'arrêt immédiat, sans appel à `onImpact` ni à `onEnd`.
 */
export function throwDart(
  container: HTMLElement,
  { dart, color, at: [x, y], from, to, last, ho, settle = 0, onLand, onImpact, onEnd }: DartThrow,
): () => void {
  const fx = direct(container, onEnd);
  const el = fx.add(element('div', 'tv-dart', dartSvg(color)));
  const pose = (dx: number, dy: number, tilt: number, scale = 1): string =>
    `translate(${x + dx}px, ${y + dy}px) rotate(${tilt}deg) scale(${scale})`;
  el.style.transform = pose(0, 0, DART_TILT);

  const land = (): void => {
    const show = (): void => {
      fx.count(onImpact(), from, to)();
      if (last) fx.wait(HOLD_MS, fx.finish);
    };
    if (settle > 0) {
      onLand?.();
      fx.wait(settle, show);
    } else {
      show();
    }
    if (dart.segment === 0) {
      fx.animate(
        el,
        [
          { transform: pose(0, 0, DART_TILT), opacity: 1 },
          { transform: pose(30, -20, 70), opacity: 1, offset: 0.25 },
          { transform: pose(70, 243, 190), opacity: 0 },
        ],
        { duration: FALL_MS, easing: 'ease-in', fill: 'forwards' },
      );
    } else {
      ring(fx, [x, y], IMPACT_RADIUS, '#fff', 450);
      fx.animate(el, WOBBLE.map((d) => ({ transform: pose(0, 0, DART_TILT + d) })), { duration: WOBBLE_MS });
      if (!last) {
        fx.animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, delay: Math.max(FADE_DELAY_MS, settle), fill: 'forwards' });
      }
    }
    if (ho) {
      fx.animate(
        fx.add(element('div', 'tv-ho', fr.hoHoHo)),
        [
          { transform: 'scale(0.3)', opacity: 0 },
          { transform: 'scale(1.1)', opacity: 1, offset: 0.12 },
          { transform: 'scale(1)', opacity: 1, offset: 0.2 },
          { transform: 'scale(1)', opacity: 1, offset: 0.85 },
          { transform: 'scale(1)', opacity: 0 },
        ],
        { duration: HO_MS, fill: 'forwards' },
      );
    }
  };
  fx.animate(
    el,
    [{ transform: pose(START_X, START_Y, DART_TILT, START_SCALE) }, { transform: pose(0, 0, DART_TILT) }],
    { duration: FLIGHT_MS, easing: 'cubic-bezier(0.35, 0, 0.85, 0.7)' },
    land,
  );
  return fx.stop;
}

/** Copie allumée d'une case d'un numéro qui vient d'être fermé par tous, posée sur la vraie. */
function litCopy(fx: Director, cell: Element): HTMLElement {
  const copy = element('div', `${cell.className} tv-lit`, ...[...cell.childNodes].map((node) => node.cloneNode(true)));
  copy.classList.remove('dead');
  return fx.add(copy, cell);
}

/** Points gagnés, en vol de la case vers le score ; ils disparaissent en arrivant, et `then` est appelée. */
function gain(
  fx: Director,
  points: number,
  color: string,
  [x, y]: Point,
  [toX, toY]: Point,
  then: () => void,
): void {
  const el = fx.add(element('div', 'tv-gain', `+${points}`));
  el.style.color = color;
  const pose = (px: number, py: number, scale: number): string =>
    `translate(${px}px, ${py}px) translate(-50%, -50%) scale(${scale})`;
  fx.animate(
    el,
    [
      { transform: pose(x, y, 0.5), opacity: 0, easing: 'ease-out' },
      // Visibles et en plein élan jusqu'au score, qui ne change qu'à leur arrivée.
      { transform: pose(x, y, 1.2), opacity: 1, offset: 0.3, easing: 'cubic-bezier(0.5, 0, 0.8, 0.7)' },
      { transform: pose(toX, toY, 0.7), opacity: 1 },
    ],
    { duration: GAIN_MS, fill: 'forwards' },
    () => {
      el.remove();
      then();
    },
  );
}

/** Marque de Cricket à montrer. */
export interface MarkTrace {
  /** Grille, déjà dans l'état qui suit la marque. */
  body: HTMLElement;
  mark: Mark;
  /** Couleur du joueur. */
  color: string;
  before: GameState;
  after: GameState;
  onEnd(): void;
}

/**
 * La case s'allume et la marque se trace. Numéro fermé : une onde part de la
 * case. Points : ils s'envolent vers les scores qui les reçoivent ; chacun garde
 * l'ancien total jusqu'à leur arrivée, puis défile. Numéro fermé par tous : sa
 * colonne s'éteint case par case, celle qui vient d'être touchée après son tracé.
 * Une marque que le moteur ignore allume la case, rien de plus. À la fin ou à
 * l'arrêt, la grille est rendue telle qu'elle était, scores exacts compris.
 * Renvoie l'arrêt immédiat, sans appel à `onEnd`.
 */
export function traceMark(
  container: HTMLElement,
  { body, mark: { player, target }, color, before, after, onEnd }: MarkTrace,
): () => void {
  const fx = direct(container, onEnd);
  const cell = body.querySelector(`[data-player="${player}"] .tv-marks[data-target="${target}"]`)!;
  const scores = after.players.map((_, i) => body.querySelector<HTMLElement>(`[data-player="${i}"] .tv-score`)!);
  // Toutes les mesures d'abord : en intercaler avec les ajouts referait la mise en page à chaque fois.
  const { centerX, centerY } = boxIn(fx.layer, cell);
  const center: Point = [centerX, centerY];
  const ends = scores.map((el): Point => {
    const box = boxIn(fx.layer, el);
    return [box.right - GAIN_END_INSET, box.centerY];
  });

  const marks = after.players[player].marks[target];
  const added = marks > before.players[player].marks[target];
  const close = after.closes[player];
  const closed = added && marks === close;

  let lit = cell;
  if (isDeadTarget(after, target) && !isDeadTarget(before, target)) {
    [...body.querySelectorAll(`[data-target="${target}"]`)].forEach((el, i) => {
      const copy = litCopy(fx, el);
      if (el === cell) lit = copy;
      const delay = Math.max(i * DIM_STEP_MS, el === cell ? TRACE_CLOSING_MS * TRACE_DRAWN : 0);
      fx.animate(copy, [{ opacity: 1 }, { opacity: 0 }], { duration: DIM_MS, delay, fill: 'forwards' });
    });
  }

  const flash = fx.add(element('div', 'tv-flash'), lit);
  flash.style.background = color;
  fx.animate(flash, [{ opacity: 1 }, { opacity: 0 }], { duration: FLASH_MS, easing: 'ease-out', fill: 'forwards' });

  if (added && marks <= close) {
    // Longueur ramenée à 1 par `pathLength` (voir les marques de src/tv/screens.ts).
    const drawn = { strokeDasharray: '1 1', strokeDashoffset: '0' };
    // À 2 touches, la première en trace deux d'un coup.
    const strokes = [...lit.querySelectorAll('path')].slice(close === 2 && marks === 1 ? -2 : -1);
    for (const stroke of strokes) {
      fx.animate(
        stroke,
        [{ ...drawn, strokeDashoffset: '1', stroke: color }, { ...drawn, stroke: color, offset: TRACE_DRAWN }, drawn],
        { duration: closed ? TRACE_CLOSING_MS : TRACE_MS, easing: 'ease-out' },
      );
    }
  }
  if (closed) {
    ring(fx, center, CLOSING_RADIUS, color, WAVE_MS);
    fx.animate(
      lit.querySelector('svg')!,
      [{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(1)' }],
      { duration: PULSE_MS, delay: PULSE_DELAY_MS },
    );
  }

  after.players.forEach(({ score: to }, i) => {
    const from = before.players[i].score;
    if (to === from) return;
    gain(fx, to - from, color, center, ends[i], fx.count(scores[i], from, to));
  });
  return fx.stop;
}
