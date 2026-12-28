import { fr } from '../../i18n/fr';
import type { Point } from '../effects';
import type { SceneInfo } from '../killer-show';
import {
  bandedSky,
  disc,
  drawCrowd,
  drawGlow,
  glow,
  impact,
  jitter,
  lastHit,
  lifeBar,
  openArena,
  pixelDecor,
  poseAt,
  valueAt,
  windowArea,
  type Arena,
  type Moves,
  type Track,
} from './brawl';
import { drawFighter, FIGHT_POSES, OUTFITS, type FightPose } from './fighter';
import { faceOff } from './portraits';
import { big, child, COVER, cry, drawing, ease, fade, flash, mix, random, shake, star, strokeLine, svg, type SceneStage } from './stage';

type Ctx = CanvasRenderingContext2D;

/** Le combat commence sous les portraits, qui sortent aussitôt (ms). */
const FIGHT_START_MS = 1380;
/** Décor peint d'avance, pendant que les portraits sont immobiles (ms). */
const DECOR_MS = 700;

/*
 * Deux horloges, en secondes depuis le début du combat : le temps de la scène,
 * et celui du combat, suspendu 0,5 s pendant « FIGHT ! ». Tables et impacts sont
 * dans le temps du combat ; le décor, lui, ne s'arrête jamais.
 */
const FREEZE_AT = 1.3;
const FREEZE = 0.5;
const fightTime = (sceneTime: number): number =>
  sceneTime < FREEZE_AT ? sceneTime : Math.max(FREEZE_AT, sceneTime - FREEZE);
/** Instant de la scène (ms) où le combat, reparti, en est à `t` s. */
const sceneMs = (t: number): number => (t + FREEZE) * 1000;

const FIGHT_CRY_MS = 960;
const FINAL_ROUND_MS = 480;
const FADE_MS = 5100;
const ARENA_S = 5.4;

/** Coups portés, et leur éclat : un échange de chaque côté, puis le coup double qui les sépare. */
const HITS: readonly { time: number; at: Point }[] = [
  { time: 1.58, at: [514, 272] },
  { time: 1.79, at: [446, 272] },
  { time: 1.94, at: [510, 330] },
  { time: 2.14, at: [450, 320] },
  { time: 2.22, at: [480, 300] },
];
const HIT_TIMES = HITS.map(({ time }) => time);
/** Boules d'énergie : elles se chargent, partent l'une contre l'autre, se heurtent, puis explosent. */
const CHARGE = 2.62;
const RELEASE = 3.08;
const CLASH = 3.32;
const EXPLOSION = 3.8;
const CALM = 4.4;

const MOVES: readonly Moves<FightPose>[] = [
  [
    [0, 'idle'], [1.55, 'punch'], [1.67, 'idle'], [1.76, 'block'], [1.9, 'kick'], [2.04, 'idle'], [2.1, 'block'],
    [2.24, 'hurt'], [2.45, 'idle'], [2.6, 'charge'], [3.05, 'shoot'], [EXPLOSION, 'hurt'], [4.2, 'idle'],
  ],
  [
    [0, 'idle'], [1.55, 'block'], [1.67, 'idle'], [1.76, 'punch'], [1.9, 'hurt'], [2.04, 'idle'], [2.1, 'kick'],
    [2.24, 'hurt'], [2.45, 'idle'], [2.6, 'charge'], [3.05, 'shoot'], [EXPLOSION, 'hurt'], [4.2, 'idle'],
  ],
];
/** Passage d'une pose à la suivante (s). */
const POSE_S = 0.075;
/** Distance de chacun au milieu de l'écran, et hauteur de leurs sauts en arrière (px). */
const APART: Track = [
  [0, 640], [0.45, 235], [1.4, 235], [1.53, 104], [2.2, 104], [2.46, 338], [3.78, 350], [3.98, 392], [CALM, 300],
];
const HOP: Track = [[0, 0], [2.2, 0], [2.31, 52], [2.42, 0], [3.78, 0], [3.9, 64], [4.02, 0]];

const FLOOR_Y = 496;
/** Hauteur du choc des deux boules. */
const BEAM_Y = 300;
/** Bande utile du canvas des combattants, puis de celui du public (px). */
const FIGHTERS_BAND = { top: 104, height: 416 };
const CROWD_BAND = { top: 336, height: 96 };

/** Combat à l'instant de l'image en cours. */
interface Moment {
  t: number;
  /** Place des deux combattants, et sens de leur regard. */
  rivals: readonly { x: number; facing: number; color: string }[];
}

/** Temple au soleil couchant, portique, dallage et cerisiers. */
function paintTemple(): HTMLCanvasElement {
  return pixelDecor((pen) => {
    const { ctx, rect, dot } = pen;
    const polygon = (points: readonly Point[], color: string): void => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.fill();
    };
    bandedSky(pen, ['#1a1145', '#2c1759', '#48206c', '#702c78', '#a03c78', '#d0556d', '#f07c5c', '#ffab5e']);
    for (let i = 0; i < 34; i++) rect((i * 197) % 960, (i * 71) % 150, 3, 3, '#ffffffaa');
    dot(480, 262, 150, '#ff9a5c55');
    dot(480, 262, 126, '#ffd27a');
    dot(480, 262, 108, '#fff0b4');
    for (const [x, y, width] of [[120, 150, 190], [640, 120, 230], [330, 205, 150], [700, 240, 180]]) {
      rect(x, y, width, 9, '#ffb98a88');
      rect(x + 30, y - 9, width - 80, 9, '#ffb98a66');
    }
    polygon(
      [
        [-240, 400], [-240, 310], [-120, 350], [0, 330], [90, 290], [190, 345], [300, 318], [420, 356], [560, 346],
        [680, 312], [790, 342], [880, 288], [960, 322], [1080, 350], [1200, 300], [1200, 400],
      ],
      '#7c3a78',
    );
    // Pagodes à quatre étages.
    for (const x of [96, 864]) {
      for (let floor = 0; floor < 4; floor++) {
        const [y, w] = [372 - floor * 62, 70 - floor * 11];
        rect(x - w * 0.62, y - 46, w * 1.24, 46, '#2a1244');
        for (const i of [-1, 0, 1]) rect(x + i * w * 0.36 - 5, y - 34, 10, 18, '#ffc65a');
        polygon(
          [[x - w - 20, y - 40], [x - w, y - 52], [x - w / 2, y - 66], [x + w / 2, y - 66], [x + w, y - 52], [x + w + 20, y - 40]],
          '#160a2c',
        );
      }
      rect(x - 3, 86, 6, 40, '#160a2c');
    }
    // Portique rouge.
    const [red, darkRed] = ['#c22a33', '#7e1526'];
    for (const x of [300, 634]) {
      rect(x, 190, 26, 212, red);
      rect(x + 18, 190, 8, 212, darkRed);
    }
    rect(276, 226, 408, 20, red);
    rect(276, 240, 408, 6, darkRed);
    rect(466, 176, 28, 54, darkRed);
    // Linteaux courbes : bord du haut, puis bord du bas, chacun de `half` px de part et d'autre du milieu.
    for (const [half, top, middle, bottomHalf, bottom, bottomMiddle, color] of [
      [244, 146, 184, 232, 176, 204, '#2a0c18'],
      [228, 174, 202, 222, 190, 214, red],
    ] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(480 - half, top);
      ctx.quadraticCurveTo(480, middle, 480 + half, top);
      ctx.lineTo(480 + bottomHalf, bottom);
      ctx.quadraticCurveTo(480, bottomMiddle, 480 - bottomHalf, bottom);
      ctx.fill();
    }
    // Dallage en perspective.
    rect(-240, 398, 1440, 292, '#5b3350');
    for (let i = 0; i < 8; i++) rect(-240, 398 + i * i * 4.6 + i * 5, 1440, 3, '#3a1c3a');
    for (let i = -16; i <= 16; i++) strokeLine(ctx, [[480 + i * 52, 398], [480 + i * 294.6, 690]], 4, '#3a1c3a');
    rect(-240, 394, 1440, 8, '#8d5270');
    ctx.fillStyle = '#ffb06a2e';
    ctx.beginPath();
    ctx.ellipse(480, 440, 330, 46, 0, 0, 7);
    ctx.fill();
    // Cerisiers des deux bords ; leur feuillage continue hors de l'écran.
    for (const u of [-1, 1]) {
      const x = 480 + u * 480;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#1c0b22';
      for (const [width, x0, y0, x1, y1, x2, y2] of [
        [26, 0, 400, -24, 300, -14, 190],
        [14, -18, 250, -90, 190, -150, 176],
        [10, -16, 210, -60, 140, -110, 120],
      ]) {
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x + u * x0, y0);
        ctx.quadraticCurveTo(x + u * x1, y1, x + u * x2, y2);
        ctx.stroke();
      }
      for (const side of [-1, 1]) {
        for (let i = 0; i < 46; i++) {
          const reach = (i * 37) % 190;
          const pink = ['#d85f92', '#f08bb0', '#ffb3cb', '#c94c83'][i % 4];
          dot(x - u * side * (reach - 14), 112 + ((i * 53) % 96) + reach * 0.16, 15 + (i % 4) * 5, pink);
        }
      }
    }
  });
}

/** Lanternes qui se balancent, et dont la lueur palpite. */
function lanterns(stage: SceneStage, { world }: Arena): void {
  for (const [x, y] of [[214, 150], [746, 150], [372, 120], [588, 120]]) {
    const box = child(world, `left:${x - 52}px;top:${y - 40}px;width:104px;height:110px`);
    const halo = child(box, 'left:4px;top:10px;width:96px;height:96px;border-radius:50%;background:#ffb14a33');
    const lantern = drawing(
      '-52 -40 104 110',
      104,
      110,
      '<path d="M-2 -40H2V0H-2Z" fill="#160a2c"/><ellipse cy="18" rx="23" ry="27" fill="#e23b32"/>' +
        '<path d="M-11 6H11V30H-11Z" fill="#ffd76a"/><path d="M-12 -12H12V-6H-12ZM-12 42H12V48H-12Z" fill="#2a0c18"/>',
    );
    lantern.style.position = 'absolute';
    box.append(lantern);
    const sway = Array.from({ length: 28 }, (_, i) => ({
      transform: `translateX(${Math.sin((i / 27) * ARENA_S * 2.2 + x) * 6}px)`,
    }));
    stage.animate(box, sway, ARENA_S * 1000, { easing: 'linear' });
    stage.animate(halo, [{ transform: 'scale(.94)' }, { transform: 'scale(1.06)' }], 240, {
      iterations: 22,
      direction: 'alternate',
      easing: 'ease-in-out',
    });
  }
}

/** Aura de flammes d'un combattant qui rassemble son énergie, `power` de 0 à 1, et étincelles qui montent. */
function drawAura(ctx: Ctx, x: number, t: number, i: number, power: number, color: string): void {
  ctx.globalAlpha = 0.75 * power;
  ctx.fillStyle = color;
  // Une par une : là où deux flammes se croisent, la couleur est plus dense.
  for (let k = 0; k < 11; k++) {
    const height = 90 + Math.abs(Math.sin(t * 17 + k * 2.1 + i)) * 210;
    const flame = x + (k - 5) * 19;
    ctx.beginPath();
    ctx.moveTo(flame - 15, 498);
    ctx.lineTo(flame + random(-5, 5), 498 - height);
    ctx.lineTo(flame + 15, 498);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#fff';
  for (let k = 0; k < 9; k++) {
    const rise = (t * 1.7 + k * 0.27) % 1;
    ctx.fillRect(x + Math.sin(k * 9 + i) * 110, 500 - rise * 320, 6, 6 + rise * 18);
  }
}

/** Arc électrique brisé, d'un point à `reach` px de là, au hasard. */
function drawArc(ctx: Ctx, [x, y]: Point, reach: number, width: number, color: string): void {
  const angle = random(0, 2 * Math.PI);
  const points = Array.from({ length: 7 }, (_, i) => {
    const jag = i % 6 ? 13 : 0;
    const d = (reach * i) / 6;
    return [x + Math.cos(angle) * d + random(-jag, jag), y + Math.sin(angle) * d + random(-jag, jag)];
  });
  strokeLine(ctx, points, width, color);
}

/** Dessins des énergies, avec leurs halos calculés d'avance. */
function energy(): (ctx: Ctx, moment: Moment) => void {
  const halos = { charge: glow('#3f9dff'), ball: glow('#2f8dff'), palms: glow('#6fd0ff'), clash: glow('#ffffff') };

  /** Boule qui grossit entre les mains, aspire la lumière et crépite ; `k` de 0 à 1. */
  const drawCharge = (ctx: Ctx, x: number, y: number, t: number, k: number, color: string): void => {
    drawGlow(ctx, halos.charge, x, y, 60 + k * 120, 0.95);
    for (let j = 0; j < 20; j++) {
      const angle = j * 0.314 + (j % 3) * 0.2;
      const far = 1 - ((t * 2.6 + j * 0.137) % 1);
      const [from, to] = [26 + far * 210, 44 + far * 254];
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
      strokeLine(ctx, [[x + dx * from, y + dy * from], [x + dx * to, y + dy * to]], 2 + far * 3, j % 3 ? '#8fe0ff' : '#fff');
    }
    const radius = 12 + k * 32;
    for (const [size, fill] of [[1.22, color], [1.05, '#1c62f2'], [0.8, '#4db4ff'], [0.52, '#fff']] as const) {
      disc(ctx, [x, y], radius * size + random(-2, 2), fill, 0);
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.5;
    for (let j = 0; j < 3; j++) {
      const angle = t * 22 + j * 2;
      ctx.beginPath();
      ctx.arc(x, y, radius * (0.95 - j * 0.2), angle, angle + 1.6);
      ctx.stroke();
      drawArc(ctx, [x, y], 50 + k * 70, 3, '#d8f8ff');
    }
  };

  /** Boule lancée, de rayon `radius` en `x`, et sa traînée depuis les paumes en `palms` ; `color` : son liseré. */
  const drawBeam = (ctx: Ctx, palms: number, x: number, radius: number, facing: number, t: number, color: string): void => {
    const y = BEAM_Y;
    drawGlow(ctx, halos.ball, x, y, radius * 2.3, 0.9);
    drawGlow(ctx, halos.palms, palms, y, radius * 1.3, 0.8);
    // Traînée torsadée, du liseré au cœur blanc.
    for (const [size, fill] of [[1.12, color], [0.98, '#1550e6'], [0.74, '#3fa8ff'], [0.44, '#b5f0ff'], [0.2, '#fff']] as const) {
      const half = (q: number): number => radius * size * (0.34 + 0.62 * q) + Math.sin(q * 15 - t * 42 + size * 5) * radius * 0.09;
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) ctx.lineTo(mix(palms, x, i / 14), y - half(i / 14));
      for (let i = 14; i >= 0; i--) {
        ctx.lineTo(mix(palms, x, i / 14), y + half(i / 14) + Math.sin((i / 14) * 13 - t * 38) * radius * 0.08);
      }
      ctx.fillStyle = fill;
      ctx.fill();
    }
    for (let j = 0; j < 3; j++) {
      const strand = Array.from({ length: 17 }, (_, i) => {
        const q = i / 16;
        return [mix(palms, x, q), y + Math.sin(q * 11 - t * 30 + j * 2.1) * radius * (0.25 + 0.5 * q)];
      });
      strokeLine(ctx, strand, 4, '#e9fcff');
    }
    // Langues d'énergie rabattues vers l'arrière.
    for (let j = 0; j < 9; j++) {
      const angle = (j / 8 - 0.5) * 2.7;
      const length = facing * radius * (1.1 + 0.55 * Math.abs(Math.sin(t * 23 + j * 1.9)));
      const [rootX, rootY] = [x - facing * Math.cos(angle) * radius * 0.72, y + Math.sin(angle) * radius * 0.95];
      const lift = Math.sin(angle) * radius;
      ctx.fillStyle = j % 2 ? '#3fa8ff' : '#1550e6';
      ctx.beginPath();
      ctx.moveTo(rootX, rootY - radius * 0.24);
      ctx.quadraticCurveTo(rootX - length * 0.6, rootY + lift * 0.34, rootX - length, rootY + lift * 0.16);
      ctx.quadraticCurveTo(rootX - length * 0.4, rootY + radius * 0.12, rootX, rootY + radius * 0.24);
      ctx.fill();
    }
    for (const [ahead, size, fill] of [
      [0, 1.1, color],
      [0, 1, '#1c62f2'],
      [0.07, 0.84, '#4db4ff'],
      [0.14, 0.64, '#bff3ff'],
      [0.2, 0.44, '#fff'],
    ] as const) {
      disc(ctx, [x + facing * ahead * radius, y], radius * size + random(-2, 2), fill, 0);
    }
    for (let j = 0; j < 4; j++) {
      const angle = t * facing * 19 + j * 1.6;
      ctx.strokeStyle = j % 2 ? '#fff' : '#9be6ff';
      ctx.lineWidth = 5 - j * 0.6;
      ctx.beginPath();
      ctx.arc(x, y, radius * (0.92 - j * 0.15), angle, angle + 1.7);
      ctx.stroke();
    }
    // Anneaux de souffle qui remontent la traînée.
    ctx.strokeStyle = '#d8f8ff';
    for (let j = 0; j < 3; j++) {
      const q = (t * 2.6 + j / 3) % 1;
      const height = radius * (1.5 - q * 0.55);
      ctx.globalAlpha = (1 - q) * 0.95;
      ctx.lineWidth = 6 * (1 - q) + 1.5;
      ctx.beginPath();
      ctx.ellipse(x - facing * q * Math.max(Math.abs(x - palms), radius), y, height * 0.26, height, 0, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };

  /**
   * Choc des deux boules en `x` : lueur, étoile, arcs et éclats. L'étoile tourne et
   * palpite lentement, sans scintiller (photosensibilité).
   */
  const drawClash = (ctx: Ctx, x: number, t: number): void => {
    const y = BEAM_Y;
    const age = (t - 3.3) / 0.5;
    drawGlow(ctx, halos.clash, x, y, 190 + age * 60, 0.9);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 2);
    for (const [size, fill] of [[150, '#4db4ff'], [108, '#fff']] as const) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let j = 0; j < 20; j++) {
        const reach = (j % 2 ? 0.34 : 1) * size * (0.75 + age * 0.5) * (0.97 + 0.15 * Math.sin(j * 2.4 + t * 9));
        ctx.lineTo(Math.cos(j * 0.314) * reach, Math.sin(j * 0.314) * reach);
      }
      ctx.fill();
    }
    ctx.restore();
    for (let j = 0; j < 5; j++) drawArc(ctx, [x, y], random(130, 250), 4, j % 2 ? '#fff' : '#9be6ff');
    for (let j = 0; j < 16; j++) {
      const angle = j * 0.393 + t * 2;
      const reach = 90 + ((t * 3 + j * 0.31) % 1) * 230;
      ctx.fillStyle = j % 2 ? '#fff' : '#8fe0ff';
      ctx.fillRect(x + Math.cos(angle) * reach - 5, y + Math.sin(angle) * reach - 5, 10, 10);
    }
  };

  /** Explosion qui les repousse : trois disques qui s'effacent, et éclats à leurs deux couleurs. */
  const drawExplosion = (ctx: Ctx, k: number, colors: readonly string[]): void => {
    const spread = Math.sqrt(k);
    ctx.globalAlpha = 1 - k;
    for (const [fill, reach] of [['#1c62f2', 620], ['#6fd0ff', 500], ['#fff', 360]] as const) {
      disc(ctx, [480, 302], 70 + spread * reach, fill, 0);
    }
    ctx.globalAlpha = 1;
    const side = 18 * (1 - k) + 4;
    for (let i = 0; i < 22; i++) {
      const angle = i * 0.2856;
      const reach = spread * (260 + ((i * 83) % 260));
      ctx.fillStyle = colors[i % 2 ? 0 : 1];
      ctx.fillRect(480 + Math.cos(angle) * reach - 9, 302 + Math.sin(angle) * reach * 0.7 + k * k * 160 - 9, side, side);
    }
  };

  return (ctx, { t, rivals }) => {
    ctx.lineCap = ctx.lineJoin = 'round';
    if (t > CHARGE && t < RELEASE) {
      for (const { x, facing, color } of rivals) {
        drawCharge(ctx, x - facing * 62, FLOOR_Y - 137, t, (t - CHARGE) / (RELEASE - CHARGE), color);
      }
    } else if (t >= RELEASE && t < EXPLOSION) {
      const k = ease((t - RELEASE) / (CLASH - RELEASE));
      const middle = 480 + Math.sin(t * 17) * 24 * k;
      const radius = mix(34, 72, k) + Math.sin(t * 46) * 3;
      rivals.forEach(({ x, facing, color }, i) => {
        const palms = x + facing * 164;
        const ball = mix(palms + facing * 18, middle - facing * 70, k);
        drawBeam(ctx, palms, ball, radius, facing, t + i * 0.4, color);
      });
      if (k === 1) drawClash(ctx, middle, t);
    } else if (t >= EXPLOSION && t < CALM) {
      drawExplosion(ctx, (t - EXPLOSION) / (CALM - EXPLOSION), rivals.map(({ color }) => color));
    }
  };
}

/** Pétales de cerisier en gros pixels, devant tout, dans la partie visible de la fenêtre. */
function blossoms(stage: SceneStage, { world }: Arena): void {
  const box = child(world, 'left:0;top:0;width:960px;height:540px;image-rendering:pixelated');
  stage.paint(
    ARENA_S,
    (ctx, t) => {
      for (let i = 0; i < 22; i++) {
        const drift = i * 173 + Math.sin(t * 2 + i) * 26 - t * 38;
        const x = (((drift % 1000) + 1000) % 1000) - 20;
        const y = (i * 97 + t * (60 + (i % 5) * 18)) % 560;
        ctx.fillStyle = i % 3 ? '#ffb3cb' : '#f08bb0';
        // Calés sur les gros pixels : ils restent nets.
        ctx.fillRect(Math.round(x / 3) * 3, Math.round(y / 3) * 3, 9, 6);
      }
    },
    1 / 3,
    box,
  );
}

/** « FIGHT ! » sur un éclat rouge, pendant 0,9 s ; l'écran tremble quand il se pose. */
function fightCry(stage: SceneStage, { box }: Arena): void {
  const blast = svg(
    stage,
    `<g transform="translate(480 268)"><polygon points="${star(16, 440, 250)}" fill="#15161a"/>` +
      `<polygon points="${star(16, 405, 228)}" fill="#d3162a"/></g>`,
  );
  blast.style.transformOrigin = '480px 268px';
  stage.animate(
    blast,
    [
      { transform: 'scale(0) rotate(-20deg)' },
      { transform: 'scale(1.08) rotate(3deg)', offset: 0.5 },
      { transform: 'none' },
    ],
    240,
  );
  const title = big(stage, fr.fight, 224, 150, '#ffe14a');
  title.style.textShadow = '0 6px 0 #ff8a1f,0 20px 0 #15161a';
  stage.animate(
    title,
    [
      { transform: 'scale(4.5) rotate(-9deg)', opacity: 0 },
      { transform: 'scale(.9) rotate(-4deg)', opacity: 1, offset: 0.6 },
      { transform: 'scale(1.05) rotate(-4deg)', opacity: 1, offset: 0.8 },
      { transform: 'rotate(-4deg)', opacity: 1 },
    ],
    300,
    { easing: 'ease-in' },
  );
  stage.at(170, () => {
    flash(stage, 0.8, 200);
    shake(stage, box, 320, 14);
  });
  for (const part of [blast, title]) fade(stage, part, 760, 180);
}

/** Tout le combat, sur le décor `decor`, à partir de maintenant. */
function brawl(stage: SceneStage, rivals: readonly number[], decor: HTMLCanvasElement): void {
  const arena = openArena(stage, decor);
  const { box, world } = arena;
  const visible = windowArea(stage);
  const colors = rivals.map((player) => stage.who(player).color);
  const moment: Moment = { t: 0, rivals: [] };

  lanterns(stage, arena);
  stage.paint(
    ARENA_S,
    (ctx, sceneTime) => {
      const t = fightTime(sceneTime);
      const beam = t >= RELEASE && t < EXPLOSION;
      const near = t - lastHit(HIT_TIMES, t) < 0.1;
      jitter(arena, near ? 7 : beam ? 5 : t >= EXPLOSION && t < 4.1 ? 15 : 0);
      drawCrowd(ctx, visible, sceneTime, [near || beam ? 15 : 6, beam ? 15 : 8], ['#1c0b28', '#2b1338']);
      ctx.fillStyle = '#8d5270';
      ctx.fillRect(visible.left, 396, visible.width, 8);
    },
    1,
    world,
    { ...visible, ...CROWD_BAND },
  );
  // La nuit tombe pendant que l'énergie monte.
  const night = child(world, `${COVER};background:#04041e;opacity:0`);
  stage.at(sceneMs(2.55), () => stage.animate(night, [{ opacity: 0 }, { opacity: 0.8 }], 200, { easing: 'ease-in-out' }));
  stage.at(sceneMs(EXPLOSION), () => {
    stage.animate(night, [{ opacity: 0.8 }, { opacity: 0 }], 120, { easing: 'ease-in-out' }).onfinish = () => night.remove();
  });

  stage.paint(
    ARENA_S,
    (ctx, sceneTime) => {
      const t = fightTime(sceneTime);
      const apart = valueAt(APART, t);
      // Ils entrent en sautillant.
      const hop = valueAt(HOP, t) + (t < 0.45 ? Math.abs(Math.sin(t * 14)) * 34 : 0);
      moment.t = t;
      moment.rivals = colors.map((color, i) => {
        const facing = i ? -1 : 1;
        return { x: 480 - facing * apart, facing, color };
      });
      const power = ease((t - 2.55) / 0.2) * (1 - ease((t - EXPLOSION) / 0.12));
      if (power > 0) moment.rivals.forEach(({ x, color }, i) => drawAura(ctx, x, t, i, power, color));
      moment.rivals.forEach(({ x, facing, color }, i) => {
        const { name, pose } = poseAt(FIGHT_POSES, MOVES[i], t, () => POSE_S);
        if (name === 'idle') {
          // Il se balance d'un pied sur l'autre, même pendant « FIGHT ! ».
          const sway = Math.sin(sceneTime * 9 + i * 2);
          pose.dip += sway * 7;
          pose.frontHand = [pose.frontHand[0], pose.frontHand[1] + sway * 8];
        }
        ctx.fillStyle = '#0007';
        ctx.beginPath();
        ctx.ellipse(x, 500, 104 - hop * 0.5, 15, 0, 0, 7);
        ctx.fill();
        drawFighter(ctx, [x, FLOOR_Y - hop], facing, pose, color, OUTFITS[i], sceneTime);
      });
    },
    1,
    world,
    { ...visible, ...FIGHTERS_BAND },
  );
  // Seulement le temps des énergies ; un peu moins fin : ce ne sont que des lueurs.
  const energies = child(world, 'left:0;top:0;width:960px;height:540px');
  stage.at(sceneMs(CHARGE), () => {
    const draw = energy();
    stage.paint(CALM - CHARGE + 0.1, (ctx) => draw(ctx, moment), 0.75, energies, visible);
  });
  blossoms(stage, arena);
  HITS.forEach(({ time, at }, i) => stage.at(sceneMs(time), () => impact(stage, world, at, i)));

  const shown = [box, lifeBar(stage, rivals[0], true), lifeBar(stage, rivals[1], false)];
  const title = big(stage, fr.knockedOut, 40, 32, '#ff3b3b');
  title.style.textShadow = '0 4px 0 #fff';
  shown.push(title);

  stage.at(FINAL_ROUND_MS, () => cry(stage, fr.finalRound, 92, 'left:0;top:190px;width:960px;color:#fff', 400));
  stage.at(FIGHT_CRY_MS, () => fightCry(stage, arena));
  stage.at(3100, () => flash(stage, 0.7, 160));
  stage.at(sceneMs(RELEASE), () => flash(stage, 0.6, 160));
  stage.at(4290, () => flash(stage, 0.95, 300));
  for (const part of shown) fade(stage, part, FADE_MS, 280);
}

/**
 * Jeu de combat : les portraits des deux rivaux face à face, puis leur combat,
 * comme sur une borne d'arcade. Chacun rend coup pour coup, et l'explosion finale
 * les repousse tous les deux : la partie continue.
 */
export const fight: SceneInfo = {
  moment: 'duel',
  ms: 6850,
  fullscreen: true,
  play(stage, { player, target }) {
    let decor: HTMLCanvasElement;
    stage.at(DECOR_MS, () => {
      decor = paintTemple();
    });
    faceOff(stage, player, target, FIGHT_START_MS, () => brawl(stage, [player, target], decor));
  },
};
