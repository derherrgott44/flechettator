import { fr } from '../../i18n/fr';
import type { Point } from '../effects';
import type { SceneInfo } from '../killer-show';
import {
  around,
  bandedSky,
  disc,
  drawCrowd,
  drawGlow,
  glow,
  impact,
  INK_LINE,
  jitter,
  joint,
  lastHit,
  lifeBar,
  limb,
  openArena,
  paintedCanvas,
  pixelDecor,
  poseAt,
  shape,
  valueAt,
  windAt,
  windowArea,
  type Arena,
  type Moves,
  type Pose,
  type Track,
  type Wave,
} from './brawl';
import { big, child, COVER, cry, drawing, fade, flash, mix, random, say, shake, strokeLine, type SceneStage } from './stage';

type Ctx = CanvasRenderingContext2D;

const SCENE_MS = 5500;
const ON_GUARD_MS = 560;
const FINAL_DUEL_MS = 4050;
const FADE_MS = 5200;

/** Coups d'épée et leur éclat : le premier frappe, le second répond, les lames se croisent, puis se heurtent en plein saut. */
const HITS: readonly { time: number; at: Point }[] = [
  { time: 1.68, at: [568, 262] },
  { time: 2.01, at: [392, 262] },
  { time: 2.43, at: [480, 212] },
  { time: 3.2, at: [480, 152] },
];
const HIT_TIMES = HITS.map(({ time }) => time);
/** Du dernier choc à la retombée, le temps est suspendu, les lames l'une contre l'autre (s). */
const LEAP = 3.2;
const LANDING = 3.8;

type KnightPose = 'guard' | 'salute' | 'raise' | 'strike' | 'parry' | 'cross' | 'leap';

/** Pose d'un chevalier : le bouclier est dans la main de derrière ; `sword` : angle de l'épée (radians). */
interface ArmedPose extends Pose {
  sword: number;
}

const KNIGHT_POSES: Record<KnightPose, ArmedPose> = {
  guard: { lean: 8, dip: 12, frontHand: [26, -134], sword: -0.95, backHand: [60, -158], frontFoot: [46, 0], backFoot: [-50, 0] },
  /** Épée droite devant le heaume. */
  salute: { lean: 2, dip: 2, frontHand: [42, -176], sword: -1.57, backHand: [-30, -120], frontFoot: [24, 0], backFoot: [-26, 0] },
  /** Épée levée derrière la tête. */
  raise: { lean: -12, dip: 12, frontHand: [-22, -262], sword: -2.5, backHand: [56, -160], frontFoot: [44, 0], backFoot: [-58, 0] },
  /** Fente, épée tendue. */
  strike: { lean: 34, dip: 20, frontHand: [106, -186], sword: 0.12, backHand: [14, -138], frontFoot: [86, 0], backFoot: [-74, 0] },
  /** À l'abri du bouclier, épée en arrière. */
  parry: { lean: -12, dip: 24, frontHand: [-44, -120], sword: -2.6, backHand: [70, -186], frontFoot: [46, 0], backFoot: [-64, 0] },
  /** Lame contre lame. */
  cross: { lean: 28, dip: 16, frontHand: [92, -172], sword: -0.98, backHand: [4, -140], frontFoot: [78, 0], backFoot: [-72, 0] },
  leap: { lean: 26, dip: 0, frontHand: [88, -196], sword: -0.92, backHand: [6, -150], frontFoot: [44, -46], backFoot: [-58, -34] },
};

const MOVES: readonly Moves<KnightPose>[] = [
  [
    [0, 'guard'], [0.62, 'salute'], [1.25, 'guard'], [1.42, 'raise'], [1.62, 'strike'], [1.8, 'guard'], [1.9, 'parry'],
    [2.12, 'guard'], [2.22, 'raise'], [2.38, 'cross'], [2.62, 'guard'], [2.86, 'raise'], [3.14, 'leap'], [4.02, 'guard'],
  ],
  [
    [0, 'guard'], [0.62, 'salute'], [1.25, 'guard'], [1.5, 'parry'], [1.72, 'raise'], [1.95, 'strike'],
    [2.12, 'guard'], [2.22, 'raise'], [2.38, 'cross'], [2.62, 'guard'], [2.86, 'raise'], [3.14, 'leap'], [4.02, 'guard'],
  ],
];
/** Passage à une pose (s) : sec pour frapper, posé pour saluer et revenir en garde. */
const poseSeconds = (name: KnightPose): number =>
  name === 'strike' || name === 'cross' ? 0.06 : name === 'salute' || name === 'guard' ? 0.16 : 0.1;

/** Distance de chacun au milieu de l'écran, et hauteur de leur saut (px). */
const APART: Track = [
  [0, 660], [0.55, 262], [1.35, 262], [1.6, 182], [2.2, 182], [2.4, 172], [2.56, 172], [2.74, 320], [2.9, 320],
  [LEAP, 172], [LANDING, 172], [4.02, 290],
];
const HOP: Track = [[0, 0], [2.9, 0], [LEAP, 60], [3.78, 52], [4.02, 0]];

const FLOOR_Y = 496;
/** Agrandissement des chevaliers. */
const SIZE = 1.2;
/** Bande utile du canvas des chevaliers, puis de celui des bannières, du public et des torches (px). */
const KNIGHTS_BAND = { top: 12, height: 504 };
const YARD_BAND = { top: 240, height: 192 };

const STEEL = '#d5dde8';
const STEEL_SHADE = '#8d98ab';
const STEEL_DARK = '#5b6475';
const GOLD = '#e8b63a';
const LEATHER = '#6b3d1c';

/** Soleret, autour de la cheville ; tassettes, ceinture et boucle, autour des hanches. */
const SABATON = [[-12, -3], [11, -4], [19, 4], [38, 11], [38, 15], [-13, 15]];
const BELT = [[-27, -12], [27, -11], [27, 1], [-27, 1]];
const BUCKLE = [[4, -14], [18, -14], [18, 3], [4, 3]];
/** Heaume, autour du centre de la tête : métal, ombre, puis fente de la visière. */
const HELMET = [[-22, 24], [-24, -8], [-17, -24], [0, -31], [17, -25], [25, -9], [29, 3], [24, 20], [10, 29], [-14, 29]];
const HELMET_SHADE = [[-22, 24], [-24, -8], [-17, -24], [-8, -28], [-10, 0], [-7, 29], [-14, 29]];
const VISOR = [[1, -9], [27, -7], [28, 1], [1, -1]];
const BREATHS: readonly Point[] = [[14, 9], [21, 9], [14, 16], [21, 15], [14, 22]];
/** Épaulière, autour de l'épaule. */
const PAULDRON = [[-20, 9], [-20, -9], [-6, -20], [13, -17], [22, 0], [17, 13]];
/** Bouclier, autour de son centre : bord, champ, puis moitié dans l'ombre. */
const SHIELD = [[-29, -40], [0, -46], [29, -40], [29, 4], [18, 30], [0, 46], [-18, 30], [-29, 4]];
const SHIELD_FIELD = [[-22, -34], [0, -39], [22, -34], [22, 3], [13, 25], [0, 37], [-13, 25], [-22, 3]];
const SHIELD_SHADE = [[-22, -34], [0, -39], [0, 37], [-13, 25], [-22, 3]];
/** Épée, la main à l'origine et la pointe vers la droite. */
const BLADE = [[12, -8], [136, -6], [156, 0], [136, 6], [12, 8]];
const GUARD = [[4, -25], [13, -25], [13, 25], [4, 25]];
const HILT = [[-24, -5], [5, -5], [5, 5], [-24, 5]];

/** Taille du dessin d'un bouclier dans son repère (px), et finesse : il reste net une fois agrandi. */
const [SHIELD_WIDTH, SHIELD_HEIGHT] = [64, 98];
const SHIELD_DENSITY = 2.4;

/** Bouclier d'un joueur, à sa couleur et à son numéro, dessiné une seule fois ; `facing` : -1 s'il sera retourné. */
function paintShield(number: number, color: string, facing: number): HTMLCanvasElement {
  return paintedCanvas(Math.round(SHIELD_WIDTH * SHIELD_DENSITY), Math.round(SHIELD_HEIGHT * SHIELD_DENSITY), (ctx) => {
    ctx.scale(SHIELD_DENSITY, SHIELD_DENSITY);
    ctx.translate(SHIELD_WIDTH / 2, SHIELD_HEIGHT / 2);
    ctx.lineJoin = 'round';
    shape(ctx, SHIELD, '#fff');
    shape(ctx, SHIELD_FIELD, color, 0);
    shape(ctx, SHIELD_SHADE, '#0003', 0);
    // Un numéro retourné d'avance se lit à l'endroit sur le chevalier de droite.
    ctx.scale(facing, 1);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = INK_LINE;
    ctx.lineWidth = 5;
    ctx.font = `900 ${number > 9 ? 32 : 42}px Roboto, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(String(number), 0, -1);
    ctx.fillText(String(number), 0, -1);
  });
}

/** Un chevalier, et ce qui ne change pas d'une image à l'autre. */
interface Knight {
  color: string;
  facing: number;
  shield: HTMLCanvasElement;
  /** Passages récents de sa lame : instant, milieu et pointe, pour la traînée. */
  trail: { t: number; middle: Point; tip: Point }[];
}

/** Reflet de la lame, dans le repère de l'épée : un seul dégradé, créé au premier duel et gardé tant que la page est ouverte. */
let steelShine: CanvasGradient | undefined;

function drawSword(ctx: Ctx, [x, y]: Point, angle: number): void {
  if (!steelShine) {
    steelShine = ctx.createLinearGradient(0, -8, 0, 8);
    for (const [stop, color] of [[0, '#fff'], [0.5, '#dfe7f2'], [0.52, '#9aa6b9'], [1, '#7d899d']] as const) {
      steelShine.addColorStop(stop, color);
    }
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  shape(ctx, BLADE, steelShine, 3.5);
  strokeLine(ctx, [[18, 0], [118, 0]], 2.5, '#8a96aa');
  shape(ctx, GUARD, GOLD, 3.5);
  shape(ctx, HILT, LEATHER, 3);
  disc(ctx, [-28, 0], 8, GOLD, 3);
  ctx.restore();
}

function drawLeg(ctx: Ctx, hip: Point, foot: Point, color: string, shade: string): void {
  const ankle: Point = [foot[0] - 3, foot[1] - 14];
  const knee = joint(hip, ankle, 57, -1);
  limb(ctx, [hip, knee, ankle], [17, 14, 11], color, shade, 3.5);
  ctx.save();
  ctx.translate(ankle[0], ankle[1]);
  // En l'air, la pointe du pied tombe.
  if (foot[1] < -15) ctx.rotate(0.45);
  shape(ctx, SABATON, color, 3.5);
  strokeLine(ctx, [[14, 2], [10, 14]], 2, shade);
  strokeLine(ctx, [[23, 6], [20, 14]], 2, shade);
  ctx.restore();
  const [x, y] = knee;
  disc(ctx, knee, 13, color);
  shape(ctx, [[x + 4, y - 13], [x + 18, y - 2], [x + 5, y + 11]], color, 3);
  disc(ctx, [x + 1, y - 1], 4, GOLD, 2);
}

/** Plumet au vent et heaume, autour du centre de la tête. */
function drawHelmet(ctx: Ctx, color: string, wave: Wave): void {
  const plume = [
    [-6, -26], [-16, -46], [-40, -56 + wave(0, 3)], [-66, -40 + wave(1, 6)], [-84, -14 + wave(2, 8)],
    [-60, -20 + wave(2, 6)], [-62, -2 + wave(3, 7)], [-40, -14 + wave(1, 4)], [-22, -16],
  ];
  shape(ctx, plume, color);
  strokeLine(ctx, [[-14, -34], [-40, -40 + wave(0, 3)], [-62, -24 + wave(2, 6)]], 3, '#fff8');
  shape(ctx, HELMET, STEEL);
  shape(ctx, HELMET_SHADE, STEEL_SHADE, 0);
  shape(ctx, VISOR, '#0b0810', 2.5);
  // Regard qui brille dans la fente.
  ctx.fillStyle = '#ffe9a0';
  ctx.fillRect(13, -6, 7, 3);
  strokeLine(ctx, [[0, -30], [5, -9]], 4.5, GOLD);
  strokeLine(ctx, [[4, 0], [7, 27]], 4.5, GOLD);
  for (const hole of BREATHS) disc(ctx, hole, 1.7, INK_LINE, 0);
}

/** Cape au vent, autour des hanches ; `neck` : place du cou par rapport à elles. */
function drawCape(ctx: Ctx, [x, y]: Point, color: string, wave: Wave): void {
  const cape = [
    [x - 4, y + 4], [x - 30, y + 14], [-62, -20 + wave(0, 5)], [-98, 44 + wave(1, 9)], [-76, 42 + wave(2, 7)],
    [-66, 66 + wave(3, 8)], [-44, 46], [-26, 60 + wave(4, 5)], [-4, 0],
  ];
  const fold = [[x - 14, y + 14], [-44, 4 + wave(0, 5)], [-62, 44 + wave(2, 6)], [-44, 40], [-26, 52 + wave(4, 5)], [-6, 0]];
  shape(ctx, cape, color);
  shape(ctx, fold, '#0005', 0);
}

/** Tabard à la couleur du joueur, à croix blanche, et sa ceinture, autour des hanches. */
function drawTabard(ctx: Ctx, [x, y]: Point, color: string, wave: Wave): void {
  const back: Point = [x / 2 - 29, y * 0.55];
  shape(ctx, [[x - 26, y + 8], [x + 22, y + 5], [x + 31, y + 26], [25, -8], [-24, -8], back], color);
  shape(ctx, [[x - 26, y + 8], [x - 9, y + 8], [back[0] + 19, back[1]], [-6, -8], [-24, -8], back], '#0004', 0);
  strokeLine(ctx, [[x + 7, y + 14], [8, -14]], 7, '#fff');
  strokeLine(ctx, [[x * 0.6 - 14, y * 0.6], [x * 0.6 + 25, y * 0.6 - 2]], 7, '#fff');
  const hem = [[-22, 42 + wave(3, 3)], [-34, 30]];
  shape(ctx, [[-26, -4], [27, -4], [35, 38 + wave(1, 2)], [18, 32], [8, 44 + wave(2, 2)], [-7, 33], ...hem], color);
  shape(ctx, [[-26, -4], [-9, -4], [-9, 34], ...hem], '#0004', 0);
  shape(ctx, BELT, LEATHER, 3.5);
  shape(ctx, BUCKLE, GOLD, 3);
}

/** Bras d'épée en armure, épaulière et gantelet. */
function drawSwordArm(ctx: Ctx, shoulder: Point, hand: Point): void {
  const elbow = joint(shoulder, hand, 50, 1);
  limb(ctx, [shoulder, elbow, hand], [13, 12, 9], STEEL, STEEL_SHADE, 3.5);
  disc(ctx, elbow, 10, STEEL, 3);
  ctx.save();
  ctx.translate(shoulder[0], shoulder[1]);
  shape(ctx, PAULDRON, STEEL);
  strokeLine(ctx, [[-18, 4], [18, 7]], 2.5, STEEL_SHADE);
  disc(ctx, [0, -6], 4, GOLD, 2);
  ctx.restore();
  const [x, y] = hand;
  disc(ctx, hand, 12, STEEL);
  strokeLine(ctx, [[x - 5, y - 7], [x + 5, y - 6]], 2, STEEL_SHADE);
  strokeLine(ctx, [[x - 6, y + 1], [x + 6, y + 2]], 2, STEEL_SHADE);
}

/** Chevalier dans la pose `pose`, pieds en (`x`, `y`) ; `t` fait flotter cape, plumet et tabard. */
function drawKnight(ctx: Ctx, [x, y]: Point, { facing, color, shield }: Knight, pose: ArmedPose, t: number): void {
  const { lean, dip, frontHand, backHand } = pose;
  const hip: Point = [lean * 0.25, dip - 110];
  const neck: Point = [lean, dip - 200];
  const shoulder: Point = [lean + 2, dip - 184];
  /** Cou par rapport aux hanches. */
  const torso: Point = [neck[0] - hip[0], neck[1] - hip[1]];
  const wave = windAt(t, 8);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * SIZE, SIZE);
  ctx.lineCap = ctx.lineJoin = 'round';
  around(ctx, hip, () => drawCape(ctx, torso, color, wave));
  // Côté éloigné, dans l'ombre.
  drawLeg(ctx, hip, pose.backFoot, STEEL_SHADE, STEEL_DARK);
  limb(ctx, [shoulder, joint(shoulder, backHand, 48, 1), backHand], [12, 11, 9], STEEL_SHADE, STEEL_DARK, 3.5);
  drawLeg(ctx, hip, pose.frontFoot, STEEL, STEEL_SHADE);
  around(ctx, hip, () => drawTabard(ctx, torso, color, wave));
  around(ctx, [neck[0] + 7, neck[1] - 25], () => drawHelmet(ctx, color, wave));
  ctx.drawImage(
    shield,
    backHand[0] + 8 - SHIELD_WIDTH / 2,
    backHand[1] - SHIELD_HEIGHT / 2,
    SHIELD_WIDTH,
    SHIELD_HEIGHT,
  );
  drawSword(ctx, frontHand, pose.sword);
  drawSwordArm(ctx, shoulder, frontHand);
  ctx.restore();
}

/** Traînée d'une lame qui balaie l'air : à la couleur du joueur, bordée de blanc. */
function drawTrail(ctx: Ctx, { trail, color }: Knight): void {
  const [first, last] = [trail[0], trail[trail.length - 1]];
  if (trail.length < 3 || Math.hypot(first.tip[0] - last.tip[0], first.tip[1] - last.tip[1]) <= 90) return;
  // `inner` : part de la lame, depuis son milieu, que la bande laisse libre.
  for (const [fill, alpha, inner] of [[color, 0.53, 0], ['#fff', 0.69, 0.55]] as const) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const { tip } of trail) ctx.lineTo(tip[0], tip[1]);
    for (let i = trail.length - 1; i >= 0; i--) {
      const { middle, tip } = trail[i];
      ctx.lineTo(mix(middle[0], tip[0], inner), mix(middle[1], tip[1], inner));
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Château fort sous la pleine lune, et sa cour pavée. */
function paintCastle(): HTMLCanvasElement {
  return pixelDecor((pen) => {
    const { ctx, rect, dot } = pen;
    bandedSky(pen, ['#0b1230', '#101b45', '#17285c', '#213a75', '#2f528c', '#4570a0', '#6792b2', '#93b6c4']);
    for (let i = 0; i < 50; i++) rect((i * 197) % 960, (i * 71) % 210, 3, 3, i % 4 ? '#ffffff99' : '#fff');
    dot(480, 222, 166, '#cfe3ff26');
    dot(480, 222, 146, '#dcebff3d');
    dot(480, 222, 128, '#f3f1dc');
    dot(480, 222, 116, '#fffdf0');
    for (const [x, y, radius] of [[430, 180, 22], [528, 252, 28], [508, 158, 12], [440, 266, 15], [548, 196, 10]]) {
      dot(x, y, radius, '#dfdcc4');
    }
    for (const [x, y, width] of [[90, 128, 200], [640, 96, 190], [330, 300, 160], [610, 286, 170]]) {
      rect(x, y, width, 9, '#cfe0ff55');
      rect(x + 34, y - 9, width - 90, 9, '#cfe0ff40');
    }
    /** Mur crénelé, et quelques pierres apparentes. */
    const wall = (x: number, y: number, width: number, height: number, color: string, stone: string): void => {
      rect(x, y, width, height, color);
      for (let k = x; k < x + width - 6; k += 24) rect(k, y - 14, 14, 14, color);
      rect(x, y, width, 5, stone);
      for (let row = 0; row < height / 22; row++) {
        for (let k = 0; k < width / 40; k++) {
          if ((row * 7 + k * 3) % 5 === 0) rect(x + k * 40 + (row % 2) * 16, y + 16 + row * 22, 20, 3, stone);
        }
      }
    };
    const litWindow = (x: number, y: number): void => {
      rect(x, y, 12, 24, '#ffc65a');
      rect(x + 2, y - 5, 8, 5, '#ffc65a');
      rect(x + 5, y, 2, 24, '#7a4a1c');
    };
    for (const mirrored of [false, true]) {
      const place = (x: number, width: number): number => (mirrored ? 960 - x - width : x);
      wall(place(150, 104), 178, 104, 240, '#3a3f68', '#2b2f52');
      litWindow(place(180, 12), 214);
      litWindow(place(214, 12), 214);
      // Le rempart continue hors de l'écran.
      wall(place(-240, 240), 252, 240, 170, '#2d3158', '#20234294');
      wall(place(0, 170), 252, 170, 170, '#2d3158', '#20234294');
      const tower = place(30, 84);
      wall(tower, 136, 84, 300, '#343960', '#262a4c');
      ctx.fillStyle = '#2a2148';
      ctx.beginPath();
      ctx.moveTo(tower - 12, 124);
      ctx.lineTo(tower + 42, 40);
      ctx.lineTo(tower + 96, 124);
      ctx.fill();
      rect(tower + 40, 14, 4, 28, '#140f26');
      litWindow(place(64, 12), 170);
      litWindow(place(64, 12), 226);
    }
    wall(230, 318, 500, 90, '#2d3158', '#20244a');
    rect(-240, 396, 1440, 294, '#4a4660');
    for (let row = 0; row < 11; row++) {
      for (let x = -6; x < 21; x++) {
        const color = ['#5a5673', '#524e6b', '#615d7b'][(x * 3 + row * 5 + 39) % 3];
        rect(x * 66 + (row % 2) * 33, 400 + row * (14 + row * 1.4), 62, 12 + row * 3, color);
      }
    }
    rect(-240, 394, 1440, 7, '#7f7ba0');
    ctx.fillStyle = '#ffb65a1f';
    ctx.beginPath();
    ctx.ellipse(480, 462, 360, 54, 0, 0, 7);
    ctx.fill();
  });
}

/** Bannière d'un joueur sur le rempart, centrée en `x`, qui ondule. */
function drawBanner(ctx: Ctx, x: number, t: number, color: string): void {
  const [top, height, half] = [258, 120, 22];
  const wave = (k: number): number => Math.sin(t * 3 + k) * k * 0.9;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let k = 0; k <= 6; k++) ctx.lineTo(x - half + wave(k), top + k * 20);
  ctx.lineTo(x + Math.sin(t * 3 + 6) * 5, top + height - 18);
  for (let k = 6; k >= 0; k--) ctx.lineTo(x + half + wave(k), top + k * 20);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.fillRect(x - half - 5, 252, half * 2 + 10, 8);
  const middle = x + Math.sin(t * 3 + 3) * 2.7;
  ctx.fillStyle = '#ffffffcc';
  ctx.fillRect(middle - 4, 276, 8, 60);
  ctx.fillRect(middle - 15, 292, 30, 8);
}

/** Torche plantée en `x`, sa lueur et ses flammes. */
function drawTorch(ctx: Ctx, x: number, t: number, halo: HTMLCanvasElement): void {
  ctx.fillStyle = '#3a2414';
  ctx.fillRect(x - 4, 352, 8, 54);
  ctx.fillStyle = '#8d7a4a';
  ctx.fillRect(x - 10, 346, 20, 9);
  drawGlow(ctx, halo, x, 330, 78 + Math.sin(t * 15 + x) * 7, 0.55);
  for (let k = 0; k < 13; k++) {
    const rise = (t * 2.2 + k * 0.077 + x) % 1;
    const side = (1 - rise) * 13 + 3;
    ctx.fillStyle = rise < 0.3 ? '#fff3b0' : rise < 0.6 ? '#ffc13a' : '#ff6a1f';
    ctx.fillRect(x + Math.sin(k * 5 + t * 9) * 8 * (1 - rise / 2) - side / 2, 344 - rise * 46, side, side);
  }
}

/** Lames bloquées en plein saut : étoile qui tourne au point de contact. */
function drawContact(ctx: Ctx, t: number): void {
  ctx.save();
  ctx.translate(...HITS[3].at);
  ctx.rotate(t * 3);
  for (const [size, fill] of [[74, '#ffd23f'], [44, '#fff']] as const) {
    const points = Array.from({ length: 12 }, (_, i) => {
      const reach = (i % 2 ? 0.22 : 1) * size * random(0.8, 1.15);
      return [Math.cos(i * 0.5236) * reach, Math.sin(i * 0.5236) * reach];
    });
    shape(ctx, points, fill, 0);
  }
  ctx.restore();
}

/** Nuit et rayons qui tournent derrière les chevaliers, le temps du saut. */
function leapLight(stage: SceneStage, behind: HTMLElement): void {
  const [x, y] = HITS[3].at;
  child(
    behind,
    `${COVER};background:radial-gradient(circle at 720px 372px,#dbe9ff80,#dbe9ff00 300px),#05082238`,
  );
  const beams = Array.from({ length: 16 }, (_, i) => {
    const fill = i % 2 ? '#ffffff2e' : '#ffe9a02e';
    return `<path d="M0 0L860 -56V56Z" fill="${fill}" transform="rotate(${(i + 1) * 22.5})"/>`;
  });
  const rays = child(
    behind,
    `left:${x - 860}px;top:${y - 860}px;width:1720px;height:1720px`,
    drawing('-860 -860 1720 1720', 1720, 1720, beams.join('')),
  );
  const ms = (LANDING - LEAP) * 1000;
  stage.animate(rays, [{ transform: 'none' }, { transform: 'rotate(.5rad)' }], ms, { easing: 'linear' }).onfinish = () =>
    behind.remove();
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  width: number;
}

/** Gerbe de `count` étincelles qui part de `at` à l'instant `born` (s). */
function sparksFrom([x, y]: Point, born: number, count: number, seconds: number, speed: number): Spark[] {
  return Array.from({ length: count }, () => {
    const angle = random(0, 2 * Math.PI);
    const v = speed * random(0.2, 1);
    const [vx, vy] = [Math.cos(angle) * v, Math.sin(angle) * v - 120];
    return { x, y, vx, vy, born, life: random(0.35, 1) * seconds, width: random(1.5, 4) };
  });
}

/** Toutes les étincelles du duel dans un seul canvas, au lieu d'un par gerbe (`sparks`) : jusqu'à sept à la fois. */
function allSparks(stage: SceneStage): void {
  const first = HIT_TIMES[0];
  const bits = HITS.flatMap(({ time, at }) =>
    time === LEAP ? sparksFrom(at, time, 130, 1.3, 950) : sparksFrom(at, time, 44, 0.7, 640),
  );
  // Les lames crissent tant qu'elles se touchent.
  for (let i = 0; i < 5; i++) bits.push(...sparksFrom(HITS[3].at, 3.3 + i * 0.1, 16, 0.6, 480));
  stage.at(first * 1000, () => {
    stage.paint(
      LEAP + 1.3 - first,
      (ctx, elapsed) => {
        const t = elapsed + first;
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (const { x, y, vx, vy, born, life, width } of bits) {
          const age = t - born;
          if (age < 0 || age > life) continue;
          const fall = vy + 1100 * age;
          const [headX, headY] = [x + vx * age, y + (vy + 550 * age) * age];
          const worn = age / life;
          ctx.globalAlpha = 1 - worn;
          ctx.strokeStyle = worn < 0.35 ? '#fff6cf' : worn < 0.7 ? '#ffc23a' : '#ff6a14';
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(headX, headY);
          ctx.lineTo(headX - vx * 0.035, headY - fall * 0.035);
          ctx.stroke();
        }
      },
      0.6,
    );
  });
}

/** Bannières, public et torches, derrière les chevaliers. */
function yard(stage: SceneStage, arena: Arena, colors: readonly string[]): void {
  const visible = windowArea(stage);
  const halo = glow('#ff9a3c');
  stage.paint(
    SCENE_MS / 1000,
    (ctx, t) => {
      const hit = lastHit(HIT_TIMES, t);
      const near = t - hit < 0.1;
      const leaping = t >= LEAP && t < LANDING;
      jitter(arena, near ? (hit === LEAP ? 16 : 8) : leaping ? 3 : 0);
      colors.forEach((color, i) => drawBanner(ctx, i ? 758 : 202, t, color));
      drawCrowd(ctx, visible, t, near || leaping ? [15, 15] : [6, 7], ['#151836', '#1d2146']);
      ctx.fillStyle = '#7f7ba0';
      ctx.fillRect(visible.left, 396, visible.width, 7);
      for (const x of [300, 660, 24, 936]) drawTorch(ctx, x, t, halo);
    },
    1,
    arena.world,
    { ...visible, ...YARD_BAND },
  );
}

/** Les deux chevaliers, leurs traînées, et les braises qui montent devant eux. */
function duelists(stage: SceneStage, arena: Arena, knights: readonly Knight[]): void {
  stage.paint(
    SCENE_MS / 1000,
    (ctx, t) => {
      const leaping = t >= LEAP && t < LANDING;
      const apart = valueAt(APART, t);
      // Ils entrent au petit trot.
      const hop = valueAt(HOP, t) + (t < 0.55 ? Math.abs(Math.sin(t * 13)) * 14 : 0);
      knights.forEach((knight, i) => {
        const { facing, trail } = knight;
        const x = 480 - facing * apart;
        const { name, pose } = poseAt(KNIGHT_POSES, MOVES[i], t, poseSeconds);
        let [handX, handY] = pose.frontHand;
        if (name === 'guard') {
          const sway = Math.sin(t * 5 + i * 2) * 4;
          pose.dip += sway;
          handY += sway;
        }
        // Les bras tremblent, lame contre lame.
        if (leaping || name === 'cross') handX += Math.sin(t * 60 + i) * 1.6;
        pose.frontHand = [handX, handY];

        /** Point de l'épée à `k` px de la main, sur l'écran. */
        const onSword = (k: number): Point => [
          x + facing * SIZE * (handX + Math.cos(pose.sword) * k),
          FLOOR_Y - hop + SIZE * (handY + Math.sin(pose.sword) * k),
        ];
        trail.push({ t, middle: onSword(60), tip: onSword(156) });
        while (t - trail[0].t > 0.11) trail.shift();

        ctx.fillStyle = '#0007';
        ctx.beginPath();
        ctx.ellipse(x, 500, 100 - hop * 0.4, 14, 0, 0, 7);
        ctx.fill();
        drawTrail(ctx, knight);
        drawKnight(ctx, [x, FLOOR_Y - hop], knight, pose, t);
      });
      if (leaping) drawContact(ctx, t);
      for (let i = 0; i < 18; i++) {
        const rise = (t * 0.22 + i * 0.137) % 1;
        ctx.globalAlpha = 1 - rise;
        ctx.fillStyle = i % 2 ? '#ffc13a' : '#ff7a2a';
        ctx.fillRect((i * 173 + Math.sin(t * 2 + i) * 30) % 960, 420 - rise * 330, 5, 5);
      }
    },
    1,
    arena.world,
    { ...windowArea(stage), ...KNIGHTS_BAND },
  );
}

/**
 * Chevaliers : devant un château au clair de lune, les deux survivants se
 * saluent, échangent un coup chacun, croisent le fer, puis se heurtent en plein
 * saut. Ils retombent en garde, face à face : la partie continue.
 */
export const knights: SceneInfo = {
  moment: 'duel',
  ms: SCENE_MS,
  fullscreen: true,
  play(stage, { player, target }) {
    const rivals = [player, target].map((rival, i): Knight => {
      const { number, color } = stage.who(rival);
      const facing = i ? -1 : 1;
      return { color, facing, shield: paintShield(number, color, facing), trail: [] };
    });
    const arena = openArena(stage, paintCastle());
    yard(stage, arena, rivals.map(({ color }) => color));
    const behind = child(arena.world, 'left:0;top:0');
    duelists(stage, arena, rivals);

    const title = big(stage, fr.versus, 44, 30, '#ffd23f');
    title.style.textShadow = '0 4px 0 #e0102a';
    const shown = [arena.box, lifeBar(stage, player, true), lifeBar(stage, target, false), title];

    stage.at(ON_GUARD_MS, () => cry(stage, fr.onGuard, 104, 'left:0;top:146px;width:960px;color:#fff', 480));
    allSparks(stage);
    HITS.forEach(({ time, at }, i) =>
      stage.at(time * 1000, () => {
        const leap = time === LEAP;
        impact(stage, arena.world, at, i + 0.3, leap ? 1.7 : 1);
        if (leap) leapLight(stage, behind);
        // Discret, sauf le dernier : avec les traînées, plus fort ferait trop de flashs par seconde (photosensibilité).
        flash(stage, leap ? 0.95 : 0.2, leap ? 320 : 120);
      }),
    );
    stage.at(FINAL_DUEL_MS, () => {
      shake(stage, arena.box, 300, 12);
      const cryBox = say(stage, fr.finalDuel, 138, 196, '#ffd23f', 950);
      cryBox.style.textShadow = '0 8px 0 #e0102a,0 17px 0 #120e1c';
    });
    for (const part of shown) fade(stage, part, FADE_MS, 280);
  },
};
