import { fr } from '../../i18n/fr';
import type { Point } from '../effects';
import type { SceneInfo } from '../killer-show';
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  cardScale,
  child,
  drawing,
  ease,
  el,
  fade,
  flash,
  mix,
  random,
  shake,
  smallCard,
  strokeAcross,
  strokeLine,
  svg,
  type SceneStage,
} from './stage';

/** Point de l'écran, et agrandissement dû à la perspective à cet endroit. */
type Spot = [x: number, y: number, scale: number];
type Vector = [x: number, y: number, z: number];

/** Durée de la scène, instant où un cœur seul se brise, et avance du décor qui s'efface (ms). */
const SCENE_MS = 4450;
const HEARTS_MS = 4080;
const FADE_BEFORE_HEARTS_MS = 180;

/** Centre du personnage sur l'écran, puis bas de sa carte, autour duquel il bascule (px). */
const [CENTER_X, CENTER_Y] = [300, 320];
const FLOOR_Y = CENTER_Y + CARD_HEIGHT / 2;

/**
 * Carte vue de trois quarts : angles autour de son axe vertical et de son axe
 * horizontal (degrés), et recul de l'œil (px). Le CSS de la carte et les dessins
 * des canvas partagent cette projection.
 */
const TURN = 50;
const TILT = -12;
const EYE = 1400;
const [COS_TURN, SIN_TURN] = [Math.cos((TURN * Math.PI) / 180), Math.sin((TURN * Math.PI) / 180)];
const [COS_TILT, SIN_TILT] = [Math.cos((TILT * Math.PI) / 180), Math.sin((TILT * Math.PI) / 180)];

/** Longueur de la lame (px), et point de la carte où elle entre. */
const BLADE = 330;
const [WOUND_X, WOUND_Y] = [14, 22];
/** Instant du coup (s) ; le décor et les pétales suivent au même moment. */
const HIT = 2.36;
/** Distances des deux mains à la garde, le long de la poignée. */
const [NEAR_HAND, FAR_HAND] = [36, 88];

const OUTLINE = '#15161a';
const SKIN = '#e2a679';
const PETALS = ['#f7a8bd', '#e87f9c'];
const BLOOD = ['#c8182e', '#e0102a', ...PETALS];

/** Projette un point du repère de la carte : `u` en largeur, `v` en hauteur, `w` devant elle. */
function project(u: number, v: number, w: number): Spot {
  const x = u * COS_TURN + w * SIN_TURN;
  const z = w * COS_TURN - u * SIN_TURN;
  const y = v * COS_TILT - z * SIN_TILT;
  const scale = EYE / (EYE - v * SIN_TILT - z * COS_TILT);
  return [CENTER_X + x * scale, CENTER_Y + y * scale, scale];
}

/** Katana à un instant, dans le repère de la carte. */
interface Katana {
  /** Bras tendus, de 0 à 1. */
  out: number;
  /** Lame enfoncée, de 0 à 1. */
  thrust: number;
  guard: Vector;
  /** Directions de la pointe, puis du dos de la lame. */
  along: Vector;
  across: Vector;
}

/** Il est brandi, tendu à bout de bras, retourné, tremble, puis plonge dans le ventre. */
function katanaAt(t: number): Katana {
  const out = ease((t - 0.8) / 0.35);
  const turn = ease((t - 1.15) / 0.4);
  const recoil = ease((t - 1.72) / 0.28);
  const thrust = t < 2 ? 0 : Math.min(1, ((t - 2) / (HIT - 2)) ** 2);
  const angle = (turn * Math.PI) / 2;
  const tremble = t > 1.55 && t < 2 ? Math.sin(t * 75) * 2 : 0;
  return {
    out,
    thrust,
    guard: [
      WOUND_X,
      mix(mix(150, 70, out), WOUND_Y, turn) + tremble,
      mix(mix(mix(60, 210, out), 350, turn) + recoil * 32, 9, thrust),
    ],
    along: [0, -Math.cos(angle), -Math.sin(angle)],
    across: [0, -Math.sin(angle), Math.cos(angle)],
  };
}

/** Point du katana à `k` px de la garde vers la pointe (négatif : sur la poignée), et `j` px vers le dos. */
function onKatana({ guard, along, across }: Katana, k: number, j = 0): Spot {
  return project(guard[0], guard[1] + along[1] * k + across[1] * j, guard[2] + along[2] * k + across[2] * j);
}

function fillShape(ctx: CanvasRenderingContext2D, points: readonly (readonly number[])[], fill: string, outline = true): void {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (!outline) return;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Partie de la lame de `from` à `to` px de la garde, avec son fil. */
function drawBlade(ctx: CanvasRenderingContext2D, sword: Katana, from: number, to: number): void {
  if (to <= from) return;
  /** Demi-largeur, qui s'affine vers la pointe. */
  const half = (k: number): number => 11 * Math.min(1, (BLADE - k) / 70);
  const steps = Array.from({ length: 11 }, (_, i) => i / 10);
  const back = steps.map((s) => mix(from, to, s)).map((k) => onKatana(sword, k, half(k)));
  const edge = steps.map((s) => mix(from, to, s)).map((k) => onKatana(sword, k, -half(k)));
  fillShape(ctx, [...back, ...edge.reverse()], '#e9eef6');
  const shine = steps.map((s) =>
    onKatana(sword, mix(from, Math.min(to, BLADE - 30), s), -half(mix(from, to, s)) * 0.35),
  );
  strokeLine(ctx, shine, 3, '#94a1b5');
}

/**
 * Bras dans sa manche, à la bande de couleur du joueur, dont la main tient la
 * poignée à `grip` px de la garde. `far` : celui du côté le plus éloigné.
 */
function drawArm(ctx: CanvasRenderingContext2D, sword: Katana, grip: number, far: boolean, color: string): void {
  const { out, guard } = sword;
  const hand = onKatana(sword, -grip);
  const shoulder = far ? project(138, -30, 8) : project(-150, 14, 6);
  const elbow = far
    ? project(mix(138, 185, out), mix(20, 104, out), guard[2] * 0.5 + 34)
    : project(mix(-150, -225, out), mix(40, 112, out), guard[2] * 0.22 + 20);
  const [dx, dy] = [hand[0] - elbow[0], hand[1] - elbow[1]];
  const forearm = (k: number): Point => [elbow[0] + dx * k, elbow[1] + dy * k];
  const scale = (shoulder[2] + hand[2]) / 2;
  strokeLine(ctx, [elbow, hand], 34 * scale, OUTLINE);
  strokeLine(ctx, [elbow, hand], 26 * scale, SKIN);
  strokeLine(ctx, [shoulder, elbow, forearm(0.6)], 56 * scale, OUTLINE);
  strokeLine(ctx, [shoulder, elbow, forearm(0.6)], 47 * scale, '#fbf8f0');
  // Bande de la manche, en travers de l'avant-bras.
  strokeAcross(ctx, forearm(0.62), [dx, dy], 46 * scale, 10 * scale, color);
}

/** Derrière la carte : la lame qui en ressort, puis son épaisseur. */
function drawBehind(ctx: CanvasRenderingContext2D, t: number): void {
  if (t < 0.8) return;
  const sword = katanaAt(t);
  if (sword.thrust > 0) drawBlade(ctx, sword, Math.max(0, sword.guard[2]), BLADE);
  const [x, y] = [CARD_WIDTH / 2, CARD_HEIGHT / 2];
  fillShape(ctx, [project(-x, -y, 0), project(-x, y, 0), project(-x, y, -16), project(-x, -y, -16)], '#a8323d');
  fillShape(ctx, [project(-x, -y, 0), project(x, -y, 0), project(x, -y, -16), project(-x, -y, -16)], '#c9434e');
}

/** Devant la carte : les bras, et le katana tenu à deux mains. */
function drawFront(ctx: CanvasRenderingContext2D, t: number, color: string): void {
  if (t < 0.8) return;
  const sword = katanaAt(t);
  const { guard, along, thrust } = sword;
  if (thrust === 1) {
    const wound = Array.from({ length: 16 }, (_, i) =>
      project(WOUND_X + Math.cos(i * 0.393) * 11, WOUND_Y + Math.sin(i * 0.393) * 24, 1),
    );
    fillShape(ctx, wound, '#4a0912', false);
  }
  drawArm(ctx, sword, NEAR_HAND, true, color);
  // Une fois la lame retournée vers la carte, seul ce qui en dépasse est devant.
  drawBlade(ctx, sword, 0, along[2] < -0.99 ? Math.min(BLADE, guard[2]) : BLADE);
  // Poignée et son pommeau, puis garde ronde.
  const scale = onKatana(sword, -60)[2];
  strokeLine(ctx, [onKatana(sword, -6), onKatana(sword, -128)], 31 * scale, OUTLINE);
  strokeLine(ctx, [onKatana(sword, -112), onKatana(sword, -126)], 20 * scale, '#e0102a');
  const center = project(...guard);
  const disc = Array.from({ length: 20 }, (_, i) => {
    const angle = i * 0.3142;
    const tall = onKatana(sword, 0, Math.sin(angle) * 31);
    const wide = project(guard[0] + Math.cos(angle) * 31, guard[1], guard[2]);
    return [tall[0] + wide[0] - center[0], tall[1] + wide[1] - center[1]];
  });
  fillShape(ctx, disc, '#d9a520');
  drawArm(ctx, sword, FAR_HAND, false, color);
  // Doigts des deux mains, par-dessus la poignée.
  for (const hand of [NEAR_HAND, FAR_HAND]) {
    for (let i = 0; i < 4; i++) {
      const k = -(hand - 17 + i * 11.5);
      const finger = [onKatana(sword, k, 17), onKatana(sword, k, -17)];
      strokeLine(ctx, finger, 18 * scale, OUTLINE);
      strokeLine(ctx, finger, 11.5 * scale, SKIN);
    }
  }
}

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Orientation (radians) et vitesse de rotation. */
  turn: number;
  spin: number;
  size: number;
  color: string;
}

const pick = (colors: readonly string[]): string => colors[Math.floor(random(0, colors.length))];

/** Pétales qui volettent pendant `seconds` s ; `make` donne le départ de chacun. */
function petals(stage: SceneStage, count: number, seconds: number, make: () => Petal): void {
  const all = Array.from({ length: count }, make);
  stage.paint(
    seconds,
    (ctx, t, dt) => {
      ctx.globalAlpha = Math.min(1, (seconds - t) * 3);
      for (const petal of all) {
        const { turn, spin, size } = petal;
        petal.vx *= 1 - 1.3 * dt;
        petal.vy = mix(petal.vy, 95, Math.min(1, 2.2 * dt));
        petal.x += (petal.vx + Math.sin(t * 3 + turn) * 38) * dt;
        petal.y += petal.vy * dt;
        ctx.save();
        ctx.translate(petal.x, petal.y);
        ctx.rotate(turn + t * spin);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * 4 + turn)));
        ctx.fillStyle = petal.color;
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.quadraticCurveTo(size * 1.1, -size * 0.4, 0, size);
        ctx.quadraticCurveTo(-size * 1.1, -size * 0.4, 0, -size);
        ctx.fill();
        ctx.restore();
      }
    },
    0.7,
  );
}

/** Gerbe de pétales rouges et roses qui jaillit de (`x`, 345), vers la droite (1) ou la gauche (-1). */
function jet(stage: SceneStage, x: number, side: number, count: number): void {
  petals(stage, count, 1.7, () => {
    const angle = random(-0.95, 0.95);
    const speed = random(160, 900);
    return {
      x,
      y: 345,
      vx: side * Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 90,
      turn: random(0, 6),
      spin: random(-5, 5),
      size: random(8, 17),
      color: pick(BLOOD),
    };
  });
}

/** Soleil rouge, mont Fuji, brume, collines et sol ; le fond et le sol débordent de l'écran. */
const SCENERY =
  '<rect x="-240" y="-150" width="1440" height="840" fill="#efe4cc"/><circle cx="300" cy="236" r="186" fill="#c8182e"/>' +
  '<defs><linearGradient id="fuji" x2="0" y2="1"><stop stop-color="#4a5f8c"/><stop offset=".6" stop-color="#7f95b8"/>' +
  '<stop offset="1" stop-color="#c3cbd2"/></linearGradient></defs>' +
  '<path d="M150 500C390 462 520 340 606 196Q622 186 636 193T664 190T694 196C780 340 900 456 1140 500Z" fill="url(#fuji)"/>' +
  '<path d="M606 196Q622 186 636 193T664 190T694 196C716 233 740 268 766 301L742 290L730 322L704 286L686 340L662 292' +
  'L640 326L622 288L596 330L580 290L540 296C564 264 586 231 606 196Z" fill="#fff"/>' +
  '<path d="M664 190Q680 188 694 196C716 233 740 268 766 301L742 290L730 322L704 286L694 312Q690 240 664 190Z" fill="#d5deec"/>' +
  '<g fill="#efe4cc"><rect x="430" y="392" width="250" height="13" rx="7" opacity=".85"/>' +
  '<rect x="600" y="418" width="330" height="15" rx="8" opacity=".85"/>' +
  '<rect x="380" y="446" width="260" height="13" rx="7" opacity=".8"/></g>' +
  '<path d="M-240 500V474H0Q60 452 120 470T250 466T380 478T520 470T660 480T800 468T960 476H1200V500Z" fill="#5d7a5e"/>' +
  '<path d="M-240 496H1200V690H-240Z" fill="#6b4a30"/><path d="M-240 496H1200" stroke="#3a2618" stroke-width="6"/>';

/** Bandeau blanc au soleil rouge, noué à droite. */
const HEADBAND =
  '<g fill="#fff" stroke="#15161a" stroke-width="4"><path d="M330 38Q372 14 396 30Q378 40 336 48ZM330 46Q376 52 388 80Q360 72 330 56Z"/>' +
  '<path d="M8 22Q166 2 330 22V60Q166 40 8 60Z"/></g><circle cx="168" cy="32" r="15" fill="#e0102a"/>';

/**
 * Hara-kiri : devant le mont Fuji, le joueur empoigne le katana à deux mains, le
 * retourne contre lui et s'effondre. Le personnage est une copie de sa carte ;
 * la vraie reparaît, et perd ses cœurs, quand le décor s'efface.
 */
export const haraKiri: SceneInfo = {
  moment: 'self',
  ms: SCENE_MS,
  fullscreen: true,
  play(stage, { player, lost, lives }) {
    const { color } = stage.who(player);
    const [x, y] = stage.mid(player);
    const size = cardScale(stage, player);
    // Un peu plus tôt à 2 ou 3 cœurs : chacun a 300 ms pour tomber, 150 ms après le précédent.
    const heartsMs = Math.min(HEARTS_MS, SCENE_MS - 320 - 150 * (lost - 1));
    const fadeMs = heartsMs - FADE_BEFORE_HEARTS_MS;

    const scenery = svg(stage, SCENERY);
    stage.animate(scenery, [{ opacity: 0 }, { opacity: 1 }], 260);

    // Personnage : tranche et pointe de la lame, carte, puis bras et katana.
    const body = el(stage, `left:0;top:0;width:960px;height:540px;transform-origin:${CENTER_X}px ${FLOOR_Y}px`);
    stage.paint(4.4, drawBehind, 0.75, body);
    const [left, top] = [CENTER_X - CARD_WIDTH / 2, CENTER_Y - CARD_HEIGHT / 2];
    const card = smallCard(stage, player, body, `left:${left}px;top:${top}px;box-shadow:0 0 0 5px ${OUTLINE}`);
    const headband = child(card, 'left:-18px;top:-36px;width:400px;height:90px', drawing('0 0 400 90', 400, 90, HEADBAND));
    stage.paint(4.4, (ctx, t) => drawFront(ctx, t, color), 0.75, body);

    // Il part de la vraie carte, plus grande à moins de 6 joueurs.
    const departure = `translate(${x - CENTER_X}px, ${y - FLOOR_Y + (CARD_HEIGHT / 2) * size}px) scale(${size})`;
    stage.animate(body, [{ transform: departure }, { transform: 'none' }], 400);
    stage.animate(headband, [{ transform: 'scaleX(0)' }, { transform: 'none' }], 200, { delay: 300 });
    const facing = (tilt: number, turn: number): Keyframe => ({
      transform: `perspective(${EYE}px) rotateX(${tilt}deg) rotateY(${turn}deg)`,
    });
    stage.animate(card, [facing(0, 0), facing(TILT, TURN)], 330, { delay: 450, easing: 'ease-in-out' });

    petals(stage, 26, 4, () => ({
      x: random(0, 960),
      y: random(-380, 40),
      vx: random(-30, 30),
      vy: 95,
      turn: random(0, 6),
      spin: random(-2, 2),
      size: random(8, 14),
      color: pick(PETALS),
    }));

    const hitMs = HIT * 1000;
    stage.at(hitMs, () => {
      flash(stage, 0.75, 240);
      shake(stage, scenery, 320, 13);
      jet(stage, 318, 1, 75);
      stage.at(60, () => jet(stage, 205, -1, 45));
      // Il vacille, puis bascule sur le côté.
      stage.animate(
        body,
        [
          { transform: 'none' },
          { transform: 'translateX(-20px) rotate(-4deg)', offset: 0.07 },
          { transform: 'rotate(3deg)', offset: 0.15 },
          { transform: 'rotate(-2deg)', offset: 0.23 },
          { transform: 'rotate(0deg)', offset: 0.3 },
          { transform: 'rotate(4deg)', offset: 0.48, easing: 'ease-in' },
          { transform: 'translate(50px, -20px) rotate(-52deg)', offset: 0.82 },
          { transform: 'translate(50px, -20px) rotate(-46deg)', offset: 0.9 },
          { transform: 'translate(50px, -20px) rotate(-52deg)' },
        ],
        1300,
        { easing: 'linear' },
      );
      const seal = el(
        stage,
        'left:655px;top:58px;width:270px;height:78px;border:7px solid #c8182e;border-radius:10px;color:#c8182e;' +
          'font-weight:900;font-size:46px;line-height:64px;text-align:center;white-space:nowrap',
        fr.haraKiri,
      );
      stage.animate(
        seal,
        [
          { transform: 'scale(3) rotate(12deg)', opacity: 0 },
          { transform: 'rotate(-7deg)', opacity: 1 },
        ],
        230,
        { delay: 420, easing: 'ease-in' },
      );
      fade(stage, seal, fadeMs - hitMs, 250);
    });
    for (const box of [scenery, body]) fade(stage, box, fadeMs, 250);
    stage.loseHearts(player, lives, lost, heartsMs);
  },
};
