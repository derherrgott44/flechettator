import { fr } from '../i18n/fr';
import { loadTvCelebration, saveTvCelebration } from '../storage';
import { svgElement } from '../ui/board';
import { fitText } from '../ui/fit';
import { element } from './dom';
import { drawGift, sleigh, sleighBackdrop, type GiftColors } from './noel';
import { targetSvg } from './target';

/** Animation de victoire : « dans le mille », feu d'artifice, pluie d'or, ou traîneau avec le thème de Noël. */
export type Celebration = 'bullseye' | 'fireworks' | 'gold' | 'sleigh';

const CELEBRATIONS: readonly Celebration[] = ['bullseye', 'fireworks', 'gold', 'sleigh'];

const FIREWORK_COLORS = ['#ff5a68', '#4da3ff', '#ffb52e', '#3ecf8e', '#ffd23f', '#ffffff'];
const GOLD_COLORS = ['#ffd23f', '#ffe9a0', '#ffb52e', '#fff7d6'];
/** Dos des confettis dorés. */
const GOLD_BACK = '#c98a12';
/** Part de la couleur du gagnant gardée par le fond : le nom, en blanc, reste lisible dans les quatre. */
const BULLSEYE_SHADE = 0.44;
const GOLD_SHADE = 0.6;

/** Fondu vers l'écran final, à la fin de l'animation (s). */
const FADE_S = 0.6;
/** Pas de temps maximal (s) : une image en retard ne doit pas téléporter les particules. */
const MAX_STEP_S = 0.05;
/** Densité maximale du canvas : au-delà, le Fire Stick ralentit sans gain visible. */
const MAX_DENSITY = 1.5;
/** Tailles du nom (px), dans le repère de 960 × 540 de l'écran. */
const NAME_MAX_PX = 173;
const NAME_MIN_PX = 14;

/** Dimensions du repère de l'écran (px). */
const DESIGN_WIDTH = 960;
const DESIGN_HEIGHT = 540;
/** Cadeaux lâchés par le traîneau, et leurs couleurs. */
const GIFTS = 16;
const GIFT_COLORS: readonly GiftColors[] = [
  ['#e0102a', '#fff'],
  ['#3ecf8e', '#e0102a'],
  ['#4da3ff', '#ffd23f'],
  ['#ffb52e', '#c8102e'],
];

/** Freinage des étincelles par l'air (par s). */
const DRAG = 1.7;
/** Niveaux d'opacité des étincelles : celles de même couleur et de même niveau sont tracées ensemble. */
const ALPHA_LEVELS = 5;
/** Étincelles par fusée : assez pour une gerbe fournie, assez peu pour rester fluide sur le Fire Stick. */
const ROCKET_SPARKS = 50;

/** Étincelle d'une explosion ; positions en px, vitesses en px/s, temps en s. */
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  color: string;
  age: number;
  life: number;
}

/** Fusée qui monte jusqu'à `burstY`, où elle éclate. */
interface Rocket {
  x: number;
  y: number;
  vy: number;
  burstY: number;
  colors: readonly string[];
}

/** Confetti doré ; `phase` décale son balancement et sa rotation. */
interface Flake {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  color: string;
  age: number;
}

/** Ce qu'une animation peut modifier. */
interface Stage {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Fond opaque, sur tout l'écran. */
  overlay: HTMLElement;
  /** Tout ce qui est devant le fond : décor, canvas et texte. */
  content: HTMLElement;
  text: HTMLElement;
  /** Couleur du gagnant. */
  color: string;
}

/** Une animation : sa durée (s) et le dessin de chaque image, `t` secondes après le début. */
interface Scene {
  duration: number;
  frame(t: number, dt: number): void;
}

/**
 * Tire une animation au hasard, différente de la dernière (mémorisée sur la
 * télé, ou le temps de la page si le stockage est indisponible). Le traîneau
 * n'est proposé qu'avec le thème de Noël (`noel`).
 */
export function pickCelebration(random: () => number = Math.random, noel = false): Celebration {
  const last = loadTvCelebration();
  const choices = CELEBRATIONS.filter((kind) => kind !== last && (noel || kind !== 'sleigh'));
  const kind = choices[Math.floor(random() * choices.length)];
  saveTvCelebration(kind);
  return kind;
}

function pick<T>(values: readonly T[]): T {
  return values[Math.floor(Math.random() * values.length)];
}

/** Couleur `#rrggbb` assombrie : `share` est la part gardée, de 0 (noir) à 1. */
function darker(color: string, share: number): string {
  return `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(color.slice(i, i + 2), 16) * share)).join(', ')})`;
}

/** Calque en HTML placé derrière le canvas. */
function backdrop({ content }: Stage, className: string, svg: SVGSVGElement): HTMLElement {
  const layer = document.createElement('div');
  layer.className = className;
  layer.append(svg);
  content.prepend(layer);
  return layer;
}

/** Fait surgir le texte en `duration` secondes, un peu trop grand puis à sa taille, puis le laisse respirer. */
function popText({ text }: Stage, t: number, duration: number): void {
  if (t < 0) return;
  const p = Math.min(1, t / duration) - 1;
  const scale = Math.max(0.05, 1 + 2.2 * p ** 3 + 1.2 * p ** 2);
  text.style.opacity = String(Math.min(1, (p + 1) * 3));
  text.style.transform = `scale(${scale * (1 + 0.02 * Math.sin(t * 3))})`;
}

/** Fusées et étincelles ; `trail` est la longueur des traînées, en secondes de vol. */
function pyrotechnics({ ctx, width, height }: Stage, trail: number) {
  let sparks: Spark[] = [];
  let rockets: Rocket[] = [];

  /** Explosion de `count` étincelles, à `speed` px/s au plus. */
  const burst = (
    x: number,
    y: number,
    { count, speed, life, gravity, colors }: {
      count: number;
      speed: number;
      life: number;
      gravity: number;
      colors: readonly string[];
    },
  ): void => {
    for (let i = 0; i < count; i++) {
      // Angles répartis tout autour : une gerbe ronde avec peu d'étincelles.
      const angle = ((i + Math.random()) / count) * 2 * Math.PI;
      const v = speed * (0.25 + 0.75 * Math.sqrt(Math.random()));
      sparks.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        gravity: gravity * height,
        color: pick(colors),
        age: 0,
        life: life * (0.6 + 0.4 * Math.random()),
      });
    }
  };

  const launch = (): void => {
    rockets.push({
      x: width * (0.12 + 0.76 * Math.random()),
      y: height,
      vy: -height * (0.95 + 0.3 * Math.random()),
      burstY: height * (0.14 + 0.3 * Math.random()),
      colors: [pick(FIREWORK_COLORS), '#ffffff'],
    });
  };

  const drawRockets = (dt: number): void => {
    if (rockets.length === 0) return;
    ctx.strokeStyle = '#ffe9a0';
    ctx.lineWidth = height * 0.006;
    ctx.beginPath();
    rockets = rockets.filter((rocket) => {
      rocket.y += rocket.vy * dt;
      ctx.moveTo(rocket.x, rocket.y);
      ctx.lineTo(rocket.x, rocket.y + height * 0.06);
      if (rocket.y >= rocket.burstY) return true;
      burst(rocket.x, rocket.y, {
        count: ROCKET_SPARKS,
        speed: height * 0.85,
        life: 1.5,
        gravity: 0.28,
        colors: rocket.colors,
      });
      return false;
    });
    ctx.stroke();
  };

  const drawSparks = (dt: number): void => {
    /** Étincelles de même couleur et de même niveau d'opacité, tracées d'un seul coup. */
    const groups = new Map<string, { color: string; level: number; sparks: Spark[] }>();
    const slowdown = Math.exp(-DRAG * dt);
    sparks = sparks.filter((spark) => {
      spark.age += dt;
      if (spark.age > spark.life) return false;
      spark.vx *= slowdown;
      spark.vy = spark.vy * slowdown + spark.gravity * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      const level = Math.ceil(Math.min(1, 2.2 * (1 - spark.age / spark.life)) * ALPHA_LEVELS);
      const key = spark.color + level;
      const group = groups.get(key);
      if (group) group.sparks.push(spark);
      else groups.set(key, { color: spark.color, level, sparks: [spark] });
      return true;
    });
    for (const { color, level, sparks: group } of groups.values()) {
      ctx.globalAlpha = level / ALPHA_LEVELS;
      ctx.strokeStyle = color;
      // Une étincelle s'amincit en s'éteignant.
      ctx.lineWidth = height * (0.003 + (0.004 * level) / ALPHA_LEVELS);
      ctx.beginPath();
      for (const { x, y, vx, vy } of group) {
        ctx.moveTo(x, y);
        // Le décalage garde un point visible quand l'étincelle est presque arrêtée.
        ctx.lineTo(x - vx * trail, y - vy * trail - 0.1);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  return {
    burst,
    launch,
    /** Avance de `dt` secondes et dessine fusées et étincelles. */
    draw(dt: number): void {
      ctx.lineCap = 'round';
      drawRockets(dt);
      drawSparks(dt);
    },
  };
}

/** Une fléchette géante se plante dans le bull, la cible explose, le nom surgit, puis quelques fusées. */
function bullseye(stage: Stage): Scene {
  const { ctx, width, height, overlay, content, color } = stage;
  const [centerX, centerY] = [width / 2, height / 2];
  /** Apparition de la cible, puis impact de la fléchette (s). */
  const appearS = 0.35;
  const impactS = 1;
  const target = backdrop(stage, 'tv-celebration-target', targetSvg({ thrown: [], aim: [], color }));
  const fire = pyrotechnics(stage, 0.035);
  let exploded = false;

  /** Fléchette à la fraction `p` de son vol, du coin bas droit vers le centre ; la pointe est à l'origine. */
  const drawDart = (p: number): void => {
    const eased = p * p;
    const length = height * (1.5 - 1.12 * eased);
    ctx.save();
    ctx.translate(width * (1.02 - 0.52 * eased), height * (1.12 - 0.62 * eased));
    ctx.rotate(Math.atan2(0.62 * height, 0.52 * width));
    ctx.scale(length, length);
    const shape = (fill: string, ...points: [number, number][]): void => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.fill();
    };
    shape('#d7dbe2', [0, 0], [0.28, -0.012], [0.28, 0.012]);
    shape('#8d9097', [0.28, -0.03], [0.58, -0.03], [0.58, 0.03], [0.28, 0.03]);
    shape('#15161a', [0.58, -0.013], [0.78, -0.013], [0.78, 0.013], [0.58, 0.013]);
    shape('#e0102a', [0.7, 0], [0.8, -0.11], [1, -0.11], [0.95, 0], [1, 0.11], [0.8, 0.11]);
    ctx.restore();
  };

  /** Onde de choc partie du centre, `t` secondes après son départ. */
  const drawShockwave = (t: number, duration: number, stroke: string): void => {
    if (t < 0 || t > duration) return;
    const p = t / duration;
    ctx.globalAlpha = 1 - p;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = height * 0.05 * (1 - p) + 1;
    ctx.beginPath();
    ctx.arc(centerX, centerY, (1 - (1 - p) ** 3) * width * 0.62, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.globalAlpha = 1;
  };

  return {
    duration: 7,
    frame(t, dt) {
      if (t < impactS) {
        const appeared = Math.min(1, t / appearS);
        target.style.opacity = String(appeared);
        target.style.transform = `scale(${0.8 + 0.2 * appeared + 0.05 * t})`;
        if (t > appearS) drawDart((t - appearS) / (impactS - appearS));
        return;
      }
      const since = t - impactS;
      if (!exploded) {
        exploded = true;
        overlay.style.backgroundColor = darker(color, BULLSEYE_SHADE);
        fire.burst(centerX, centerY, {
          count: 190,
          speed: height * 1.9,
          life: 1.8,
          gravity: 0.35,
          colors: [...FIREWORK_COLORS, ...GOLD_COLORS],
        });
      }
      // Secousse d'une demi-seconde, qui s'amortit.
      const shake = Math.max(0, 1 - since / 0.5) * height * 0.022;
      content.style.transform = shake
        ? `translate(${shake * Math.sin(since * 70)}px, ${shake * Math.cos(since * 57)}px)`
        : '';
      target.style.opacity = String(Math.max(0, 1 - since * 2.6));
      target.style.transform = `scale(${1.05 + since * 3.5})`;
      drawShockwave(since, 0.9, '#ffffff');
      drawShockwave(since - 0.18, 1, '#ffd23f');
      popText(stage, since - 0.12, 0.6);
      if (since > 0.9 && since < 4.6 && Math.random() < dt * 2.4) fire.launch();
      fire.draw(dt);
    },
  };
}

/** Des fusées éclatent autour du nom sur fond sombre, de plus en plus vite jusqu'au bouquet final. */
function fireworks(stage: Stage): Scene {
  const fire = pyrotechnics(stage, 0.065);
  for (let i = 0; i < 3; i++) fire.launch();
  return {
    duration: 8,
    frame(t, dt) {
      popText(stage, t - 0.7, 0.7);
      if (t < 5.6 && Math.random() < dt * (t > 3.8 ? 7 : 3)) fire.launch();
      fire.draw(dt);
    },
  };
}

/** Rayons blancs partant du centre, un secteur sur deux. */
function raysSvg(): SVGSVGElement {
  const svg = svgElement('svg', { viewBox: '-100 -100 200 200' });
  svg.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 12; i++) {
    const at = (angle: number): string => `${100 * Math.cos(angle)} ${100 * Math.sin(angle)}`;
    const from = (i * Math.PI) / 6;
    svg.append(svgElement('path', { d: `M0 0L${at(from)}L${at(from + Math.PI / 12)}Z`, fill: '#fff' }));
  }
  return svg;
}

/** Des rayons tournent derrière le nom, à la couleur du gagnant, sous des confettis dorés. */
function gold(stage: Stage): Scene {
  const { ctx, width, height, overlay, color } = stage;
  const rays = backdrop(stage, 'tv-celebration-rays', raysSvg());
  overlay.style.backgroundColor = darker(color, GOLD_SHADE);
  let flakes: Flake[] = [];

  const drop = (): void => {
    flakes.push({
      x: Math.random() * width,
      y: -height * 0.03,
      vx: (Math.random() - 0.5) * width * 0.08,
      vy: height * (0.25 + 0.3 * Math.random()),
      size: height * (0.012 + 0.014 * Math.random()),
      phase: Math.random() * 2 * Math.PI,
      color: pick(GOLD_COLORS),
      age: 0,
    });
  };

  const drawFlakes = (dt: number): void => {
    flakes = flakes.filter((flake) => {
      flake.age += dt;
      flake.vy += (height * 0.42 - flake.vy) * dt;
      flake.x += (flake.vx + Math.sin(flake.age * 3 + flake.phase) * height * 0.07) * dt;
      flake.y += flake.vy * dt;
      // La largeur oscille comme un papier qui tourne et montre son dos.
      const turn = Math.cos(flake.age * 7 + flake.phase);
      ctx.save();
      ctx.translate(flake.x, flake.y);
      ctx.rotate(flake.phase + flake.age);
      ctx.fillStyle = turn > 0 ? flake.color : GOLD_BACK;
      ctx.fillRect((-flake.size * turn) / 2, -flake.size * 0.35, flake.size * turn, flake.size * 0.7);
      ctx.restore();
      return flake.y < height * 1.05;
    });
  };

  return {
    duration: 7,
    frame(t, dt) {
      rays.style.opacity = String(0.16 * Math.min(1, t * 2));
      rays.style.transform = `rotate(${t * 14}deg)`;
      popText(stage, t - 0.1, 0.7);
      // Deux confettis par image à 60 images par seconde, davantage si elles sont plus rares.
      if (t < 5.2) for (let i = 0; i < dt * 85; i++) drop();
      drawFlakes(dt);
    },
  };
}

/**
 * Le traîneau traverse l'écran devant la lune et lâche des cadeaux, qui restent
 * au sol ; le nom surgit pendant ce temps.
 */
function sleighRide(stage: Stage): Scene {
  const { ctx, width, height, overlay, content, text } = stage;
  overlay.classList.add('tv-celebration-noel');
  content.prepend(sleighBackdrop());
  const layer = sleigh();
  // Devant les cadeaux, derrière le texte.
  text.parentElement!.before(layer);
  const sled = layer.querySelector<HTMLElement>('.tv-sleigh')!;

  // Repère de l'écran, élargi ou allongé jusqu'aux bords de la fenêtre.
  const scale = Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT);
  const [right, bottom] = [width / scale, height / scale];
  /** Durée de la traversée (s), marge pour sortir en entier de l'écran (px). */
  const rideS = 5;
  const outside = 360;

  const sledAt = (t: number): [x: number, y: number] => {
    const u = t / rideS;
    return [-outside + u * (right + 2 * outside), 215 - Math.sin(u * Math.PI) * 75 + Math.sin(t * 5) * 5];
  };

  const gifts = Array.from({ length: GIFTS }, (_, i) => {
    const size = 24 + (i % 4) * 7;
    // Écarts mêlés : des voisins au sol ne sont pas lâchés ensemble.
    const drift = (((i * 3) % 5) - 2) * 50;
    // Posés à intervalles réguliers d'un bord à l'autre de l'écran : chacun est lâché quand
    // l'arrière du traîneau, 110 px derrière son origine, passe à la bonne distance.
    const x = 40 + (i * (right - 80)) / (GIFTS - 1) - drift;
    const start = ((x + 110 + outside) / (right + 2 * outside)) * rideS;
    const y = sledAt(start)[1] + 10;
    const floor = bottom - 25 - size / 2;
    /** Durée de la chute jusqu'au sol (s), de `40 t + 210 t²` px. */
    const fallS = (Math.sqrt(40 ** 2 + 840 * (floor - y)) - 40) / 420;
    return { start, x, y, floor, fallS, size, drift, colors: GIFT_COLORS[i % GIFT_COLORS.length] };
  });

  return {
    duration: 7,
    frame(t) {
      if (t < rideS) {
        const [x, y] = sledAt(t);
        sled.style.transform = `translate(${x}px, ${y}px) rotate(${-Math.cos(t) * 4}deg)`;
      } else {
        sled.hidden = true;
      }
      ctx.save();
      ctx.scale(scale, scale);
      for (const { start, x, y, floor, fallS, size, drift, colors } of gifts) {
        const age = t - start;
        if (age < 0) continue;
        const p = Math.min(1, age / fallS);
        // Un tour complet, qui ralentit jusqu'à se poser droit.
        const angle = Math.PI * (1 - Math.cos(Math.PI * p));
        drawGift(ctx, x + drift * p, p < 1 ? y + age * 40 + 210 * age * age : floor, size, colors, angle);
      }
      ctx.restore();
      popText(stage, t - 1.6, 0.7);
    },
  };
}

const SCENES: Record<Celebration, (stage: Stage) => Scene> = { bullseye, fireworks, gold, sleigh: sleighRide };

/**
 * Lance l'animation `kind` par-dessus le contenu de `container`, qui doit être
 * dans le document : « Victoire ! », `name` et la mise en scène, pendant 7 à 8
 * secondes. Elle s'efface en fondu sur ce qui se trouve dessous, se retire puis
 * appelle `onEnd`, une seule fois.
 *
 * Renvoie l'arrêt immédiat, sans appel à `onEnd` et sans effet après la fin.
 *
 * Si l'utilisateur a demandé à réduire les animations ou si le navigateur ne
 * sait pas dessiner, rien n'est affiché et `onEnd` est appelée aussitôt.
 */
export function celebrate(
  container: HTMLElement,
  { kind, name, color, onEnd }: { kind: Celebration; name: string; color: string; onEnd: () => void },
): () => void {
  const canvas = document.createElement('canvas');
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ctx = reduced ? null : canvas.getContext('2d');
  if (!ctx) {
    onEnd();
    return () => {};
  }

  const nameElement = element('div', 'tv-celebration-name', name);
  const text = element('div', 'tv-celebration-text', element('div', 'tv-celebration-title', fr.victory), nameElement);
  const content = element('div', 'tv-celebration-content', canvas, element('div', 'tv-stage', text));
  const overlay = element('div', 'tv-celebration', content);
  container.append(overlay);
  fitText(nameElement, NAME_MAX_PX, NAME_MIN_PX);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const density = Math.min(window.devicePixelRatio || 1, MAX_DENSITY);
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  ctx.scale(density, density);

  const scene = SCENES[kind]({ ctx, width, height, overlay, content, text, color });
  let start: number | undefined;
  let last = 0;
  let request = 0;

  const stop = (): void => {
    cancelAnimationFrame(request);
    overlay.remove();
  };
  const frame = (now: number): void => {
    start ??= last = now;
    const t = (now - start) / 1000;
    if (t >= scene.duration) {
      stop();
      onEnd();
      return;
    }
    const dt = Math.min((now - last) / 1000, MAX_STEP_S);
    last = now;
    ctx.clearRect(0, 0, width, height);
    scene.frame(t, dt);
    const fading = 1 - (scene.duration - t) / FADE_S;
    if (fading > 0) {
      // Le texte s'efface d'abord : le nom de l'écran final n'est pas à la même place.
      text.style.opacity = String(Math.max(0, 1 - 2.5 * fading));
      overlay.style.opacity = String(1 - fading ** 2);
    }
    request = requestAnimationFrame(frame);
  };
  request = requestAnimationFrame(frame);
  return stop;
}
