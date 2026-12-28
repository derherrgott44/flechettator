import type { Point } from '../effects';
import { around, heading, INK_LINE, joint, limb, shape, windAt, type Pose, type Wave } from './brawl';
import { mix, strokeLine } from './stage';

type Ctx = CanvasRenderingContext2D;

/** Tenue d'un combattant ; gants, ceinture et bandeau sont à la couleur du joueur. */
interface Outfit {
  robe: string;
  robeLight: string;
  robeShade: string;
  skin: string;
  skinShade: string;
  hair: string;
  hairLight: string;
  brow: string;
  eye: string;
  /** Longue chevelure ; sinon cheveux en bataille et bandeau. */
  longHair: boolean;
}

/** Kimono blanc à gauche, rouge à droite, comme sur les portraits. */
export const OUTFITS: readonly Outfit[] = [
  {
    robe: '#f6f1e4',
    robeLight: '#fff',
    robeShade: '#c5bcab',
    skin: '#e3a577',
    skinShade: '#b87a50',
    hair: '#3a2219',
    hairLight: '#5e3a2a',
    brow: '#3a2219',
    eye: '#3a2219',
    longHair: false,
  },
  {
    robe: '#d9232e',
    robeLight: '#f4505a',
    robeShade: '#951320',
    skin: '#efb98c',
    skinShade: '#c58a5c',
    hair: '#f5c532',
    hairLight: '#ffe88a',
    brow: '#a8731a',
    eye: '#2b6cb8',
    longHair: true,
  },
];

export type FightPose = 'idle' | 'charge' | 'shoot' | 'punch' | 'kick' | 'block' | 'hurt';

export const FIGHT_POSES: Record<FightPose, Pose> = {
  /** En garde, poings levés. */
  idle: { lean: 10, dip: 8, frontHand: [70, -176], backHand: [48, -158], frontFoot: [46, 0], backFoot: [-52, 0] },
  /** Accroupi, mains en arrière autour de la boule d'énergie. */
  charge: { lean: -4, dip: 38, frontHand: [-44, -124], backHand: [-58, -100], frontFoot: [62, 0], backFoot: [-62, 0] },
  /** Fente, paumes tendues. */
  shoot: { lean: 36, dip: 34, frontHand: [132, -174], backHand: [130, -150], frontFoot: [88, 0], backFoot: [-82, 0] },
  punch: { lean: 34, dip: 18, frontHand: [146, -186], backHand: [30, -150], frontFoot: [72, 0], backFoot: [-74, 0] },
  kick: { lean: -34, dip: 6, frontHand: [34, -196], backHand: [-60, -150], frontFoot: [134, -150], backFoot: [-14, 0] },
  /** Avant-bras devant le visage. */
  block: { lean: -14, dip: 20, frontHand: [44, -222], backHand: [40, -184], frontFoot: [44, 0], backFoot: [-60, 0] },
  /** Projeté en arrière, bras en l'air. */
  hurt: { lean: -42, dip: 20, frontHand: [12, -240], backHand: [-86, -190], frontFoot: [58, -10], backFoot: [-40, 0] },
};

/** Pied nu, autour de la cheville. */
const FOOT = [[-12, 1], [11, 0], [17, 6], [30, 8], [32, 15], [-12, 15], [-16, 9]];
/** Bas de la veste et ceinture, autour des hanches. */
const SKIRT = [[-25, -8], [25, -6], [29, 19], [12, 15], [3, 25], [-10, 17], [-28, 22]];
const BELT = [[-26, -14], [26, -11], [26, 2], [-26, -1]];
const KNOT = [[4, -13], [17, -12], [17, 3], [4, 2]];
/** Visage de trois quarts, autour du centre de la tête. */
const FACE = [[-15, -18], [12, -20], [20, -9], [20, -3], [26, 5], [20, 9], [21, 15], [15, 24], [5, 25], [-9, 15], [-17, 2]];
const CHEEK = [[-15, 0], [-8, 14], [5, 24], [4, 16], [-4, 6]];
const EAR = [[-12, -1], [-4, -2], [-4, 9], [-10, 8]];
const EYE = [[9, -1], [18, 0], [17, 5], [10, 4]];
/** Cheveux de devant, puis leur reflet. */
const LONG_FRINGE = [
  [-18, 6], [-21, -12], [-13, -27], [-2, -31], [-1, -37], [9, -30], [20, -31], [17, -24], [27, -18],
  [17, -15], [20, -6], [10, -13], [8, -5], [1, -13], [-3, 1], [-8, -5], [-12, 12],
];
const LONG_SHINE = [[-12, -19], [-2, -25], [9, -24]];
const TOUSLED = [
  [-18, 2], [-22, -12], [-25, -18], [-17, -23], [-16, -32], [-7, -29], [-1, -37], [5, -29], [15, -32],
  [15, -24], [23, -20], [18, -12], [-10, -9], [-11, 2],
];
const TOUSLED_SHINE = [[-10, -23], [2, -27], [11, -24]];
const HEADBAND = [[-20, -14], [20, -17], [21, -9], [-19, -5]];

/** Couleurs d'un membre et de sa manche ou de son pantalon. */
interface Tint {
  color: string;
  shade: string;
  cloth: string;
  fold: string;
}

/** Bras nu, manche déchirée à l'épaule et gant à la couleur du joueur. */
function drawArm(ctx: Ctx, shoulder: Point, hand: Point, tint: Tint, glove: string): void {
  const elbow = joint(shoulder, hand, 52, 1);
  limb(ctx, [shoulder, elbow, hand], [13, 12, 8.5], tint.color, tint.shade);

  // Repère au bord de la manche, l'axe des x vers le coude.
  const back = -0.74 * Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1]);
  ctx.save();
  ctx.translate(mix(shoulder[0], elbow[0], 0.74), mix(shoulder[1], elbow[1], 0.74));
  ctx.rotate(heading(shoulder, elbow));
  const sleeve = [[back, 17], [-2, 18], [8, 12], [0, 7], [10, 1], [1, -5], [9, -11], [-2, -18], [back, -17]];
  shape(ctx, sleeve, tint.cloth, 3.5);
  strokeLine(ctx, [[mix(back, -4, 0.35), 5], [-5, 12]], 3, tint.fold);
  ctx.restore();

  ctx.save();
  ctx.translate(hand[0], hand[1]);
  ctx.rotate(heading(elbow, hand));
  ctx.beginPath();
  ctx.moveTo(-5, -12);
  ctx.arcTo(15, -12, 15, 13, 8);
  ctx.arcTo(15, 13, -13, 13, 8);
  ctx.arcTo(-13, 13, -13, -12, 8);
  ctx.arcTo(-13, -12, 15, -12, 8);
  ctx.closePath();
  ctx.fillStyle = glove;
  ctx.fill();
  ctx.strokeStyle = INK_LINE;
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff55';
  ctx.fillRect(-7, -8, 15, 4);
  // Doigts repliés, puis bandage du poignet.
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const y of [-4, 2, 8]) {
    ctx.moveTo(8, y);
    ctx.lineTo(14, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillRect(-17, -10, 5, 21);
  ctx.restore();
}

/** Jambe de pantalon et pied nu, posé à plat ou lancé en avant. */
function drawLeg(ctx: Ctx, hip: Point, foot: Point, { color, cloth, fold }: Tint): void {
  const ankle: Point = [foot[0] - 3, foot[1] - 15];
  const knee = joint(hip, ankle, 58, -1);
  const tilt = heading(knee, ankle) - Math.PI / 2;
  limb(ctx, [hip, knee, ankle], [21, 18, 12], cloth, fold);
  ctx.save();
  ctx.translate(ankle[0], ankle[1]);
  ctx.rotate(tilt * (foot[1] < -60 ? 0.75 : 0.12));
  shape(ctx, FOOT, color, 3.5);
  for (const x of [20, 25]) strokeLine(ctx, [[x, 9], [x + 1, 13]], 1.6, INK_LINE);
  ctx.restore();
  // Ourlet, puis pli du genou.
  const [hemX, hemY] = [Math.cos(tilt) * 15, Math.sin(tilt) * 15];
  strokeLine(ctx, [[ankle[0] - hemX, ankle[1] - hemY], [ankle[0] + hemX, ankle[1] + hemY]], 4, INK_LINE);
  strokeLine(ctx, [[knee[0] - 8, knee[1] - 4], [knee[0] + 7, knee[1] + 3]], 2.5, fold);
}

/** Longue chevelure, ou pans du bandeau, qui flottent derrière la tête. */
function drawStreamers(ctx: Ctx, { longHair, hair }: Outfit, color: string, wave: Wave): void {
  if (longHair) {
    const mane = [
      [4, -26], [-20, -22], [-34, -4 + wave(0, 2)], [-46, 20 + wave(1, 4)], [-34, 18],
      [-42, 42 + wave(2, 4)], [-25, 32], [-22, 50 + wave(3, 3)], [-8, 30], [2, 8],
    ];
    shape(ctx, mane, hair);
    return;
  }
  for (const i of [0, 1]) {
    const [near, far] = [i * 13 + wave(i, 6), i * 17 + wave(i + 1, 11)];
    shape(ctx, [[-20, -10], [-46, -12 + near], [-76, -6 + far], [-70, 4 + far], [-44, -2 + near], [-19, -3]], color, 3);
  }
}

function drawFace(ctx: Ctx, outfit: Outfit, color: string): void {
  shape(ctx, FACE, outfit.skin);
  shape(ctx, CHEEK, outfit.skinShade, 0);
  shape(ctx, EAR, outfit.skin, 2.5);
  strokeLine(ctx, [[6, -6], [18, -3]], 4.5, outfit.brow);
  shape(ctx, EYE, '#fff', 0);
  ctx.fillStyle = outfit.eye;
  ctx.fillRect(13.5, -0.5, 4, 5.5);
  strokeLine(ctx, [[9, 16], [17, 15]], 2.6, INK_LINE);
  shape(ctx, outfit.longHair ? LONG_FRINGE : TOUSLED, outfit.hair);
  strokeLine(ctx, outfit.longHair ? LONG_SHINE : TOUSLED_SHINE, 3.5, outfit.hairLight);
  if (!outfit.longHair) shape(ctx, HEADBAND, color, 3);
}

/** Veste ouverte sur le torse ; `neck` : place du cou par rapport aux hanches. */
function drawJacket(ctx: Ctx, { robe, robeLight, robeShade, skin, skinShade }: Outfit, [x, y]: Point): void {
  const back: Point = [x * 0.5 - 27, y * 0.55];
  shape(
    ctx,
    [[x - 25, y + 9], [x - 6, y - 1], [x + 17, y + 3], [x + 29, y + 19], [x * 0.45 + 30, y * 0.5], [23, -6], [-23, -8], back],
    robe,
  );
  shape(ctx, [[x - 25, y + 9], back, [-23, -8], [-10, -8], [back[0] + 13, back[1]], [x - 13, y + 11]], robeShade, 0);
  shape(ctx, [[x - 3, y + 1], [x + 21, y + 6], [11, -34]], skin, 0);
  strokeLine(ctx, [[x + 13, y + 30], [x + 4, y + 34]], 2.5, skinShade);
  // Revers.
  for (const lapel of [[[x - 4, y], [11, -34], [8, -8]], [[x + 22, y + 7], [11, -34]]]) {
    strokeLine(ctx, lapel, 7, INK_LINE);
    strokeLine(ctx, lapel, 3.4, robeLight);
  }
}

/**
 * Combattant dans la pose `pose`, pieds en (`x`, `y`), tourné vers la droite
 * (`facing` = 1) ou la gauche (-1) ; `t` fait flotter cheveux, bandeau et ceinture.
 */
export function drawFighter(
  ctx: Ctx,
  [x, y]: Point,
  facing: number,
  pose: Pose,
  color: string,
  outfit: Outfit,
  t: number,
): void {
  const { lean, dip } = pose;
  const { robe, robeShade, skin, skinShade } = outfit;
  const hip: Point = [lean * 0.25, dip - 112];
  const neck: Point = [lean, dip - 205];
  const shoulder: Point = [lean + 1, dip - 186];
  const head: Point = [neck[0] + 9, neck[1] - 28];
  const wave = windAt(t, 10);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * 1.22, 1.22);
  ctx.lineCap = ctx.lineJoin = 'round';

  around(ctx, head, () => drawStreamers(ctx, outfit, color, wave));
  // Côté éloigné, dans l'ombre.
  drawArm(ctx, shoulder, pose.backHand, { color: skinShade, shade: skinShade, cloth: robeShade, fold: INK_LINE }, color);
  drawLeg(ctx, hip, pose.backFoot, { color: skinShade, shade: skinShade, cloth: robeShade, fold: robeShade });
  limb(ctx, [[neck[0] + 2, neck[1] + 10], [head[0], head[1] + 12]], [11, 10], skin, skinShade);
  around(ctx, hip, () => drawJacket(ctx, outfit, [neck[0] - hip[0], neck[1] - hip[1]]));
  drawLeg(ctx, hip, pose.frontFoot, { color: skin, shade: skinShade, cloth: robe, fold: robeShade });
  around(ctx, hip, () => {
    shape(ctx, SKIRT, robe, 3.5);
    shape(ctx, BELT, color, 3.5);
    for (const side of [-1, 1]) {
      const end = side * 8 + wave(side, 3);
      shape(ctx, [[7, -6], [7 + end, 32], [15 + end, 31], [14, -6]], color, 3);
    }
    shape(ctx, KNOT, color, 3);
  });
  around(ctx, head, () => drawFace(ctx, outfit, color));
  drawArm(ctx, shoulder, pose.frontHand, { color: skin, shade: skinShade, cloth: robe, fold: robeShade }, color);
  ctx.restore();
}
