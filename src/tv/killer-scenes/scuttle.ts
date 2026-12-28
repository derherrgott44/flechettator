import { fr } from '../../i18n/fr';
import type { Point } from '../effects';
import type { SceneInfo } from '../killer-show';
import {
  child,
  cry,
  drawing,
  ease,
  el,
  fade,
  mix,
  random,
  shake,
  smallCard,
  strokeAcross,
  strokeLine,
  svg,
  type SceneStage,
} from './stage';

/** Durée de la scène (ms) ; instants des trois coups de hache (s). */
const SCENE_MS = 4900;
const HITS = [1, 1.5, 2];
/** Le bateau commence à couler (ms). */
const SINK_MS = 2420;

const FULL = 'left:0;top:0;width:960px;height:540px';
const OUTLINE = '#15161a';
const SKIN = '#e2a679';

/** Ciel, soleil, nuages, île au palmier ; le ciel et l'île débordent de l'écran. */
const SKY =
  '<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#2f8fd0"/><stop offset="1" stop-color="#c9ecf7"/></linearGradient></defs>' +
  '<rect x="-240" y="-150" width="1440" height="840" fill="url(#sky)"/><circle cx="820" cy="96" r="52" fill="#ffe27a"/>' +
  '<g fill="#fff"><path d="M70 120q8-34 44-28q18-36 56-14q40-8 40 28q26 2 22 22H60q-6-6 10-8Z"/>' +
  '<path d="M610 74q6-22 30-18q14-24 38-8q28-4 28 18q18 2 14 16H602q-4-6 8-8Z" opacity=".85"/></g>' +
  '<path d="M700 402Q760 340 850 362Q900 330 960 372Q1010 402 1060 420H700Z" fill="#6fae6a"/>' +
  '<path d="M790 352Q800 300 786 262M786 262q-34-10-52 14M786 262q-20-28-46-20M786 262q26-26 48-12M786 262q34-4 42 22" ' +
  'stroke="#3c7a45" stroke-width="9" fill="none" stroke-linecap="round"/>';

/** Casquette de capitaine, 200 × 110. */
const CAP =
  '<g stroke="#15161a" stroke-width="5"><path d="M22 58Q4 22 46 14Q100 -6 154 14Q196 22 178 58Z" fill="#fff"/>' +
  '<path d="M30 54Q100 38 170 54V82Q100 66 30 82Z" fill="#1c2b52"/></g>' +
  '<path d="M26 82Q100 62 174 82Q150 108 100 106Q50 108 26 82Z" fill="#15161a"/>' +
  '<path d="M100 24V60M86 48Q100 72 114 48M90 34H110" stroke="#d9a520" stroke-width="7" fill="none" stroke-linecap="round"/>';

/** Coque ; la fissure (`.crack`) et le trou (`.hole`) sont cachés. */
const HULL =
  '<defs><linearGradient id="hull" x2="0" y2="1"><stop stop-color="#b9743a"/><stop offset="1" stop-color="#7a431d"/></linearGradient></defs>' +
  '<path d="M150 318Q480 352 826 302Q806 430 706 486H282Q180 440 150 318Z" fill="url(#hull)" stroke="#15161a" stroke-width="6"/>' +
  '<path d="M168 366Q480 398 810 352M196 416Q480 440 784 402" stroke="#5c3114" stroke-width="5" fill="none"/>' +
  '<path d="M142 306Q480 342 836 290L832 318Q480 368 148 332Z" fill="#e8c088" stroke="#15161a" stroke-width="5"/>' +
  '<path class="crack" d="M716 326L700 348L722 364L702 388L724 404" stroke="#15161a" stroke-width="7" fill="none" opacity="0"/>' +
  '<path class="hole" d="M690 334L712 346L734 330L752 356L738 378L750 402L720 396L700 412L694 384L674 370Z" ' +
  'fill="#1a0d06" stroke="#15161a" stroke-width="5" opacity="0"/>';

/** Vague qui défile vers la droite (`side` = 1) ou la gauche (-1), d'une longueur d'onde en `period` ms. */
function wave(stage: SceneStage, y: number, color: string, side: number, period: number): HTMLElement {
  const crests = 'q30 -20 60 0t60 0'.repeat(14);
  const box = svg(stage, `<path d="M-360 ${y}${crests}V900H-360Z" fill="${color}"/>`);
  stage.animate(box, [{ transform: 'translate(0, 150px)' }, { transform: 'none' }], 300);
  stage.animate(
    box.firstElementChild!,
    [{ transform: 'translateX(0)' }, { transform: `translateX(${side * 120}px)` }],
    period,
    { iterations: SCENE_MS / period, easing: 'linear' },
  );
  return box;
}

/** Position de la hache à `t` s : 0, levée ; 1, plantée. */
function axeAt(t: number): number {
  if (t > HITS[2]) return 1;
  for (const hit of HITS) {
    if (t > hit - 0.13 && t <= hit) return ((t - hit + 0.13) / 0.13) ** 2;
    if (t > hit && t < hit + 0.12) return 1;
    if (t >= hit + 0.12 && t < hit + 0.3) return 1 - ease((t - hit - 0.12) / 0.18);
  }
  return 0;
}

/** Bras en uniforme, de l'épaule à la main, coude plié vers le haut ou le bas (`bend`) ; `reach` : longueur minimale. */
function drawArm(ctx: CanvasRenderingContext2D, shoulder: Point, hand: Point, bend: number, reach: number): void {
  const [dx, dy] = [hand[0] - shoulder[0], hand[1] - shoulder[1]];
  const distance = Math.hypot(dx, dy) || 1;
  const half = Math.max(distance * 0.54, 74 * reach);
  const out = Math.sqrt(half * half - (distance * distance) / 4) * bend;
  const elbow: Point = [
    shoulder[0] + dx / 2 - (dy / distance) * out,
    shoulder[1] + dy / 2 + (dx / distance) * out,
  ];
  const cuff: Point = [mix(elbow[0], hand[0], 0.6), mix(elbow[1], hand[1], 0.6)];
  strokeLine(ctx, [elbow, hand], 32, OUTLINE);
  strokeLine(ctx, [elbow, hand], 24, SKIN);
  strokeLine(ctx, [shoulder, elbow, cuff], 50, OUTLINE);
  strokeLine(ctx, [shoulder, elbow, cuff], 41, '#24366b');
  // Galon doré en travers de la manche.
  strokeAcross(ctx, cuff, [hand[0] - elbow[0], hand[1] - elbow[1]], 40, 9, '#ffd23f');
}

function drawFist(ctx: CanvasRenderingContext2D, hand: Point): void {
  strokeLine(ctx, [hand, hand], 42, OUTLINE);
  strokeLine(ctx, [hand, hand], 34, SKIN);
  for (const x of [-8, 0, 8]) {
    strokeLine(ctx, [[hand[0] + x - 2, hand[1] - 8], [hand[0] + x + 2, hand[1] + 7]], 2.5, '#8a5a3a');
  }
}

/** Les bras du capitaine et sa hache ; après le dernier coup, elle s'efface et il salue. */
function drawCaptain(ctx: CanvasRenderingContext2D, t: number): void {
  const swing = axeAt(t);
  const salute = ease((t - 2.25) / 0.25);
  const angle = mix(-0.3, 2.15, swing);
  const [x, y] = [mix(612, 628, swing), mix(196, 262, swing)];
  /** Point du manche, à `k` px de son milieu vers le fer. */
  const onAxe = (k: number): Point => [x + Math.sin(angle) * k, y - Math.cos(angle) * k];

  if (salute < 1) {
    ctx.save();
    ctx.globalAlpha = 1 - salute;
    strokeLine(ctx, [onAxe(-34), onAxe(128)], 19, OUTLINE);
    strokeLine(ctx, [onAxe(-34), onAxe(128)], 12, '#9a6232');
    ctx.translate(...onAxe(112));
    ctx.rotate(angle);
    ctx.fillStyle = '#c4ccd8';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-16, -20);
    ctx.lineTo(18, -20);
    ctx.quadraticCurveTo(44, -34, 62, -46);
    ctx.quadraticCurveTo(78, 0, 62, 46);
    ctx.quadraticCurveTo(44, 32, 18, 20);
    ctx.lineTo(-16, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Tranchant.
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(60, -34);
    ctx.quadraticCurveTo(71, 0, 60, 34);
    ctx.stroke();
    ctx.restore();
  }

  // Une main salue, l'autre reste le long du corps.
  const [upper, lower] = [onAxe(30), onAxe(-12)];
  const high: Point = [mix(upper[0], 492, salute), mix(upper[1], 140, salute)];
  const low: Point = [mix(lower[0], 556, salute), mix(lower[1], 318, salute)];
  drawArm(ctx, [518, 268], low, 1, mix(1, 0.6, salute));
  drawFist(ctx, low);
  drawArm(ctx, [518, 208], high, -1, 1);
  if (salute > 0.6) {
    const flat = [high, [high[0] - 34, high[1] - 10]];
    strokeLine(ctx, flat, 24, OUTLINE);
    strokeLine(ctx, flat, 16, SKIN);
  } else {
    drawFist(ctx, high);
  }
}

/** Éclats de bois à chaque coup, puis eau qui jaillit par le trou jusqu'à `until` s. */
function leak(until: number): (ctx: CanvasRenderingContext2D, t: number, dt: number) => void {
  const chips: { x: number; y: number; vx: number; vy: number; turn: number; length: number }[] = [];
  let drops: { x: number; y: number; vx: number; vy: number; size: number }[] = [];
  let hits = 0;
  /** Gouttes dues, dont la fraction de la prochaine. */
  let owed = 0;
  return (ctx, t, dt) => {
    for (; hits < HITS.length && t >= HITS[hits]; hits++) {
      for (let i = 0; i < 16; i++) {
        chips.push({
          x: 712,
          y: 330,
          vx: random(-260, 260),
          vy: random(-620, -220),
          turn: random(0, 6),
          length: random(8, 24),
        });
      }
    }
    ctx.fillStyle = '#b9783c';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    for (const chip of chips) {
      chip.vy += 1300 * dt;
      chip.x += chip.vx * dt;
      chip.y += chip.vy * dt;
      ctx.save();
      ctx.translate(chip.x, chip.y);
      ctx.rotate(chip.turn + t * 9);
      ctx.fillRect(-chip.length / 2, -4, chip.length, 8);
      ctx.strokeRect(-chip.length / 2, -4, chip.length, 8);
      ctx.restore();
    }
    if (t > 1.5 && t < until) {
      // Un filet après le deuxième coup, un geyser après le troisième.
      const [rate, force] = t < 2 ? [60, 330] : [420, 830];
      for (owed += rate * dt; owed >= 1; owed--) {
        drops.push({
          x: 712 + random(-10, 10),
          y: 335,
          vx: random(-110, 110),
          vy: -random(0.6, 1) * force,
          size: random(5, 14),
        });
      }
    }
    // Sous 420, la vague de devant les cache.
    drops = drops.filter(({ y }) => y <= 420);
    for (const drop of drops) {
      drop.vy += 1250 * dt;
      drop.x += drop.vx * dt;
      drop.y += drop.vy * dt;
      ctx.fillStyle = drop.size > 11 ? '#fff' : drop.size > 8 ? '#8fd6f5' : '#3fa3e0';
      ctx.beginPath();
      ctx.arc(drop.x, drop.y, drop.size, 0, 7);
      ctx.fill();
    }
  };
}

/** Bulles qui remontent là où le bateau a coulé. */
function bubbles(stage: SceneStage, parent: HTMLElement): void {
  const all = Array.from({ length: 26 }, () => ({
    x: random(400, 640),
    y: random(450, 560),
    size: random(6, 20),
    delay: random(0, 0.4),
  }));
  const draw = (ctx: CanvasRenderingContext2D, t: number): void => {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    for (const { x, y, size, delay } of all) {
      const age = (t - delay) / 0.55;
      if (age < 0 || age > 1) continue;
      ctx.globalAlpha = 1 - age * 0.5;
      ctx.beginPath();
      ctx.arc(x + Math.sin(age * 8 + size) * 8, y - age * 90, size * (0.6 + age * 0.6), 0, 7);
      ctx.stroke();
    }
  };
  stage.paint(1, draw, undefined, parent);
}

/**
 * Sabordage : le capitaine attaque sa propre barque à la hache, et coule en
 * saluant. Le personnage est une copie de la carte du joueur ; la vraie
 * reparaît, et perd ses cœurs, quand la mer s'efface.
 */
export const scuttle: SceneInfo = {
  moment: 'self',
  ms: SCENE_MS,
  fullscreen: true,
  play(stage, { player, lost, lives }) {
    // Chaque cœur a 300 ms pour tomber, 150 ms après le précédent : plus il y en a, plus la fin est resserrée.
    const heartsMs = SCENE_MS - 320 - 150 * (lost - 1);
    const fadeMs = heartsMs - 140;
    const underMs = 3780 - 0.7 * (4760 - heartsMs);

    const sky = svg(stage, SKY);
    stage.animate(sky, [{ opacity: 0 }, { opacity: 1 }], 220);
    const farWave = wave(stage, 396, '#1d6fae', 1, 2300);

    // Bateau : carte, casquette, bras et hache, eau, puis coque.
    const boat = el(stage, `${FULL};transform-origin:470px 400px`);
    smallCard(stage, player, boat, `left:235px;top:130px;box-shadow:0 0 0 4px ${OUTLINE}`);
    const cap = child(
      boat,
      'left:276px;top:48px;width:200px;height:110px;transform-origin:50% 90%',
      drawing('0 0 200 110', 200, 110, CAP),
    );
    const drawLeak = leak(underMs / 1000 + 0.2);
    const draw = (ctx: CanvasRenderingContext2D, t: number, dt: number): void => {
      drawCaptain(ctx, t);
      drawLeak(ctx, t, dt);
    };
    stage.paint(SCENE_MS / 1000, draw, 0.66, boat);
    const hull = child(boat, FULL, drawing('0 0 960 540', 960, 540, HULL));
    const damage = [null, hull.querySelector('.crack'), hull.querySelector('.hole')];
    const cries = [fr.axeHit, fr.axeHit, fr.hullBreak];
    const waves = [farWave, wave(stage, 424, '#2a8ccb', -1, 1900), wave(stage, 468, '#58b4e6', 1, 1500)];

    stage.animate(
      boat,
      [
        { transform: 'translate(-760px, 0) rotate(-3deg)' },
        { transform: 'translate(0, -6px) rotate(2deg)', offset: 0.75 },
        { transform: 'none' },
      ],
      760,
    );
    HITS.forEach((hit, i) =>
      stage.at(hit * 1000, () => {
        stage.animate(
          boat,
          [
            { transform: 'none' },
            { transform: 'translateY(16px) rotate(4deg)', offset: 0.3 },
            { transform: 'translateY(-4px) rotate(-2deg)', offset: 0.65 },
            { transform: 'none' },
          ],
          420,
        );
        shake(stage, sky, 200, 7);
        stage.animate(
          cap,
          [{ transform: 'none' }, { transform: 'translateY(-26px) rotate(-7deg)', offset: 0.4 }, { transform: 'none' }],
          340,
        );
        cry(stage, cries[i], 84, 'left:560px;top:30px;width:380px;color:#ffd23f', 230);
        damage[i]?.setAttribute('opacity', '1');
      }),
    );
    stage.at(SINK_MS, () => {
      stage.animate(
        boat,
        [
          { transform: 'none' },
          { transform: 'translateY(26px) rotate(5deg)', offset: 0.22 },
          { transform: 'translateY(110px) rotate(12deg)', offset: 0.55 },
          { transform: 'translate(20px, 430px) rotate(20deg)' },
        ],
        underMs + 170 - SINK_MS,
        { easing: 'ease-in' },
      );
    });
    // Il ne reste que des bulles et la casquette.
    stage.at(underMs, () => {
      const remains = el(stage, FULL);
      bubbles(stage, remains);
      const floating = child(remains, 'left:420px;top:356px;width:200px;height:110px', drawing('0 0 200 110', 200, 110, CAP));
      stage.animate(
        floating,
        [
          { transform: 'translateY(150px) rotate(25deg)', opacity: 0 },
          { transform: 'translateY(-22px) rotate(-9deg)', opacity: 1, offset: 0.35 },
          { transform: 'translateY(6px) rotate(6deg)', offset: 0.65 },
          { transform: 'translateY(-6px) rotate(-4deg)', opacity: 1 },
        ],
        850,
      );
      cry(stage, fr.sinking, 104, 'left:0;top:130px;width:960px;color:#fff', fadeMs - underMs);
      fade(stage, remains, fadeMs - underMs, 250);
    });
    for (const box of [sky, boat, ...waves]) fade(stage, box, fadeMs, 250);
    stage.loseHearts(player, lives, lost, heartsMs);
  },
};
