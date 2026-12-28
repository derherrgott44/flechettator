import type { Point } from '../effects';
import type { SceneInfo } from '../killer-show';
import {
  COVER,
  bolt,
  boxOf,
  burst,
  cardScale,
  drawing,
  el,
  fade,
  flyDart,
  mix,
  removeAfter,
  ring,
  shake,
  star,
  svg,
  type SceneStage,
} from './stage';

const DEGREES = 180 / Math.PI;
/** Distance de l'attaquant à la victime sur la maquette (px). */
const USUAL_REACH = 380;

/** 1 si `to` est à droite de `from` ou à la même hauteur, -1 s'il est à gauche. */
const sideOf = (from: Point, to: Point): number => (to[0] < from[0] ? -1 : 1);

/** Cœur qui éclate au lieu de se fendre (`onBreak` de `loseHearts`). */
const explode =
  (stage: SceneStage) =>
  (at: Point, ms: number): void =>
    burst(stage, at, '#ff4d5e', { count: 14, distance: 80, ms: Math.min(650, ms / 1.1), size: 11 });

/** Fléchette : elle file de l'attaquant à la victime, dont les cœurs se brisent. */
export const dart: SceneInfo = {
  moment: 'attack',
  ms: 1500,
  fullscreen: false,
  play(stage, { player, target, lost, lives }) {
    const to = stage.mid(target);
    const flying = flyDart(stage, stage.who(player).color, stage.mid(player), to);
    stage.animate(stage.cards[player], [{ transform: 'none' }, { transform: 'scale(1.06)' }, { transform: 'none' }], 350);
    stage.at(420, () => {
      shake(stage, stage.cards[target]);
      ring(stage, to, '#fff');
      fade(stage, flying, 500);
    });
    stage.loseHearts(target, lives, lost, 480);
  },
};

/** Coup de lame : une lame traverse la carte en biais, en venant du côté de l'attaquant. */
export const blade: SceneInfo = {
  moment: 'attack',
  ms: 1400,
  fullscreen: false,
  play(stage, { player, target, lost, lives }) {
    const [x, y] = stage.mid(target);
    const side = sideOf(stage.mid(player), [x, y]);
    const { left, top, width, height } = boxOf(stage, stage.cards[target]);
    // Assez longue pour dépasser la carte des deux côtés.
    const length = Math.hypot(width, height) * 1.66;
    const edge = el(
      stage,
      `left:${x - length / 2}px;top:${y - 5}px;width:${length}px;height:12px;border-radius:50%;` +
        'background:linear-gradient(90deg,#fff0,#fff 30%,#fff 70%,#fff0)',
    );
    const pose = (slide: number, stretch: number): string =>
      `rotate(${-28 * side}deg) translateX(${slide * side * length * 0.7}px) scaleX(${stretch})`;
    const cut = stage.animate(
      edge,
      [
        { transform: pose(-1, 0.2), opacity: 1 },
        { transform: pose(0, 1), opacity: 1, offset: 0.45 },
        { transform: pose(1, 0.2), opacity: 0 },
      ],
      420,
      { easing: 'linear' },
    );
    removeAfter(cut, edge);
    stage.at(170, () => {
      stage.animate(
        stage.cards[target],
        [
          { transform: 'none' },
          { transform: `translate(${14 * side}px, 10px) rotate(${4 * side}deg)` },
          { transform: 'none' },
        ],
        500,
      );
      burst(stage, [x, y], '#fff', { count: 10, distance: 170, ms: 450, size: 7 });
      const glare = el(
        stage,
        `left:${left}px;top:${top}px;width:${width}px;height:${height}px;border-radius:14px;background:#fff`,
      );
      removeAfter(stage.animate(glare, [{ opacity: 0.8 }, { opacity: 0 }], 250), glare);
    });
    stage.loseHearts(target, lives, lost, 260);
  },
};

/** Cible verrouillée : un viseur part de l'attaquant, se cale sur la victime, puis tout explose. */
export const lockOn: SceneInfo = {
  moment: 'attack',
  ms: 1700,
  fullscreen: false,
  play(stage, { player, target, lost, lives }) {
    const { color } = stage.who(player);
    const from = stage.mid(player);
    const to = stage.mid(target);
    const size = cardScale(stage, target);
    const sight = el(
      stage,
      'left:-120px;top:-120px;width:240px;height:240px',
      drawing(
        '-100 -100 200 200',
        240,
        240,
        `<g fill="none" stroke="${color}" stroke-width="7"><circle r="70"/><circle r="8" fill="${color}"/>` +
          '<path d="M0-98V-45M0 98V45M-98 0H-45M98 0H45"/></g>',
      ),
    );
    const pose = ([x, y]: Point, scale: number, turn: number): string =>
      `translate(${x}px, ${y}px) scale(${scale * size}) rotate(${turn}deg)`;
    // Il dépasse d'abord la victime, puis revient sur elle.
    const beyond: Point = [to[0] + 70 * sideOf(from, to), to[1] - 60];
    stage.animate(
      sight,
      [
        { transform: pose(from, 1.8, -90), opacity: 0 },
        { transform: pose(beyond, 1.3, -30), opacity: 1, offset: 0.45 },
        { transform: pose(to, 1, 0), opacity: 1, offset: 0.7 },
        { transform: pose(to, 0.85, 0), opacity: 1 },
      ],
      700,
    );
    stage.at(700, () => {
      sight.remove();
      ring(stage, to, color, 230 * size);
      burst(stage, to, '#ffc62e', { count: 20, distance: 220 * size, ms: 650, size: 16 });
      shake(stage, stage.cards[target], 500, 18);
    });
    stage.loseHearts(target, lives, lost, 760, explode(stage));
  },
};

/** Éclair : la foudre part de l'attaquant et frappe la victime, en quatre décharges. */
export const lightning: SceneInfo = {
  moment: 'attack',
  ms: 1400,
  fullscreen: false,
  play(stage, { player, target, lost, lives }) {
    const { color } = stage.who(player);
    const from = stage.mid(player);
    const to = stage.mid(target);
    // Même zigzag de près que de loin : un trait tous les 42 px environ.
    const segments = Math.max(4, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / 42));
    const sky = el(stage, `${COVER};background:#fff`);
    const glare = [
      { opacity: 0 },
      { opacity: 0.65, offset: 0.1 },
      { opacity: 0, offset: 0.3 },
      { opacity: 0.4, offset: 0.4 },
      { opacity: 0 },
    ];
    removeAfter(stage.animate(sky, glare, 450), sky);
    for (let i = 0; i < 4; i++) {
      stage.at(i * 85, () => {
        const d = bolt(from, to, segments, 34);
        const strike = svg(
          stage,
          '<g fill="none" stroke-linejoin="round">' +
            `<path d="${d}" stroke="${color}" stroke-width="20" opacity=".45"/>` +
            `<path d="${d}" stroke="#ffe98a" stroke-width="9"/><path d="${d}" stroke="#fff" stroke-width="4"/></g>`,
        );
        const frames = [{ opacity: 1 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }];
        removeAfter(stage.animate(strike, frames, i === 3 ? 300 : 110), strike);
      });
    }
    stage.at(120, () => {
      shake(stage, stage.cards[target], 550, 14);
      burst(stage, to, '#ffe98a', { count: 16, distance: 190, ms: 500, size: 9 });
    });
    stage.loseHearts(target, lives, lost, 260);
  },
};

/** Durée du rayon (ms) ; parts de celle-ci où il commence, puis finit de balayer la carte. */
const BEAM_MS = 850;
const SWEEP_START = 0.2;
const SWEEP_END = 0.8;

/** Laser : un rayon part de l'attaquant et balaie la carte, dont les cœurs éclatent. */
export const laser: SceneInfo = {
  moment: 'attack',
  ms: 1500,
  fullscreen: false,
  play(stage, { player, target, lost, lives }) {
    const { color } = stage.who(player);
    const from = stage.mid(player);
    const to = stage.mid(target);
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const aim = Math.atan2(to[1] - from[1], to[0] - from[0]) * DEGREES;
    // Balayage de la même largeur sur la carte, de près comme de loin.
    const spread = (USUAL_REACH / (length || USUAL_REACH)) * cardScale(stage, target);
    const [start, end] = [aim - 5 * spread, aim + 6 * spread];
    const beam = el(
      stage,
      `left:${from[0]}px;top:${from[1] - 11}px;width:${length}px;height:22px;border-radius:11px;transform-origin:0 50%;` +
        `background:linear-gradient(transparent,${color} 25%,#fff 45%,#fff 55%,${color} 75%,transparent)`,
    );
    const pose = (angle: number, x: number, y: number): string => `rotate(${angle}deg) scale(${x}, ${y})`;
    const shot = stage.animate(
      beam,
      [
        { transform: pose(start, 0, 1) },
        { transform: pose(start, 1, 1), offset: SWEEP_START },
        { transform: pose(end, 1.03, 1), offset: SWEEP_END },
        { transform: pose(end, 1.03, 0) },
      ],
      BEAM_MS,
      { easing: 'linear' },
    );
    removeAfter(shot, beam);
    for (let i = 0; i < 7; i++) {
      const ms = 180 + i * 80;
      // Étincelles au bout du rayon.
      const swept = (ms / BEAM_MS - SWEEP_START) / (SWEEP_END - SWEEP_START);
      const angle = mix(start, end, Math.max(0, swept)) / DEGREES;
      const tip: Point = [from[0] + Math.cos(angle) * length, from[1] + Math.sin(angle) * length];
      stage.at(ms, () => burst(stage, tip, i % 2 ? '#fff' : '#ffc62e', { count: 5, distance: 75, ms: 350, size: 7 }));
    }
    stage.at(180, () => shake(stage, stage.cards[target], 650, 5));
    stage.loseHearts(target, lives, lost, 420, explode(stage));
  },
};

/** Étoiles de ninja : trois étoiles d'acier se plantent à la suite dans la carte. */
export const shuriken: SceneInfo = {
  moment: 'attack',
  ms: 1500,
  fullscreen: false,
  play(stage, { player, target, lost, lives }) {
    const from = stage.mid(player);
    const [x, y] = stage.mid(target);
    const side = sideOf(from, [x, y]);
    const { width, height } = boxOf(stage, stage.cards[target]);
    const size = 92 * cardScale(stage, target);
    for (let i = 0; i < 3; i++) {
      stage.at(i * 150, () => {
        // Réparties sur la carte, dans le sens du lancer.
        const to: Point = [x + (i - 1) * 0.24 * width * side, y + (i % 2 ? 0.08 : -0.16) * height];
        const blades = el(
          stage,
          `left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px`,
          drawing(
            '-50 -50 100 100',
            size,
            size,
            `<polygon points="${star(4, 48, 15)}" fill="#cfd4de" stroke="#15161a" stroke-width="4"/><circle r="8" fill="#15161a"/>`,
          ),
        );
        stage.animate(
          blades,
          [
            { transform: `translate(${from[0]}px, ${from[1]}px) scale(1.5) rotate(0deg)` },
            { transform: `translate(${to[0]}px, ${to[1]}px) scale(1) rotate(20deg)` },
          ],
          300,
          { easing: 'linear' },
        );
        stage.at(300, () => {
          stage.animate(
            stage.cards[target],
            [
              { transform: 'none' },
              { transform: `translate(${10 * side}px, 6px) rotate(${i % 2 ? -3 : 3}deg)` },
              { transform: 'none' },
            ],
            170,
          );
          burst(stage, to, '#fff', { count: 6, distance: 70, ms: 300, size: 6 });
        });
        fade(stage, blades, 950, 200);
      });
    }
    stage.loseHearts(target, lives, lost, 620);
  },
};

/** Pas du trajet du missile ; écart latéral de ses deux virages (px). */
const PATH_STEPS = 20;
const SWERVE = 420;

/**
 * Trajet du missile d'une carte à l'autre : `at`, sa place, et `angle`, son cap
 * en degrés (0 : vers la droite), continu d'un point au suivant.
 *
 * Il part vers le milieu de l'écran et arrive par le même côté, pour ne jamais
 * en sortir : une boucle entre deux cartes du même côté, une cloche entre deux
 * cartes opposées. Une carte du milieu suit le côté de l'autre.
 */
export function missilePath(from: Point, to: Point): { at: Point; angle: number }[] {
  const inward = ([x]: Point): number => Math.sign(Math.round(480 - x));
  const leave = inward(from) || inward(to) || 1;
  const arrive = inward(to) || leave;
  // Cartes opposées : des virages plus courts, sinon il reviendrait sur ses pas.
  const swerve = leave === arrive ? SWERVE : Math.min(SWERVE, Math.abs(to[0] - from[0]) / 2);
  const curve: Point[] = [
    from,
    [from[0] + leave * swerve, from[1] - 190],
    [to[0] + arrive * swerve, to[1] - 160],
    to,
  ];
  /** Point de la courbe de Bézier. */
  const point = (t: number): Point => {
    const u = 1 - t;
    const weights = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    const along = (axis: 0 | 1): number => curve.reduce((sum, p, i) => sum + weights[i] * p[axis], 0);
    return [along(0), along(1)];
  };
  let angle = 0;
  return Array.from({ length: PATH_STEPS + 1 }, (_, i) => {
    const t = i / PATH_STEPS;
    const before = point(Math.max(t - 0.01, 0));
    const after = point(Math.min(t + 0.01, 1));
    const heading = Math.atan2(after[1] - before[1], after[0] - before[0]) * DEGREES;
    // Au plus un demi-tour depuis le point précédent : jamais de tour complet sur lui-même.
    angle = i === 0 ? heading : angle + ((((heading - angle + 180) % 360) + 360) % 360) - 180;
    return { at: point(t), angle };
  });
}

/** Missile : il serpente en laissant sa fumée, puis explose sur la victime. */
export const missile: SceneInfo = {
  moment: 'attack',
  ms: 1900,
  fullscreen: false,
  play(stage, { player, target, lost, lives }) {
    const { color } = stage.who(player);
    const to = stage.mid(target);
    const size = cardScale(stage, target);
    const path = missilePath(stage.mid(player), to);
    const rocket = el(
      stage,
      'left:-75px;top:-29px;width:150px;height:58px',
      drawing(
        '0 0 130 50',
        150,
        58,
        '<path d="M20 12H86Q118 14 128 25Q118 36 86 38H20Z" fill="#e8eaef" stroke="#15161a" stroke-width="4"/>' +
          `<path d="M88 13Q118 15 127 25Q118 35 88 37Z" fill="${color}"/>` +
          `<path d="M36 12L14 0H4L16 25L4 50H14L36 38Z" fill="${color}" stroke="#15161a" stroke-width="4"/>`,
      ),
    );
    stage.animate(
      rocket,
      path.map(({ at: [x, y], angle }) => ({ transform: `translate(${x}px, ${y}px) rotate(${angle}deg)` })),
      850,
      { easing: 'linear' },
    );
    for (let i = 0; i < 17; i++) {
      stage.at(i * 50, () => {
        // 50 ms par bouffée sur 850 : l'endroit où passe le missile.
        const place = (i / 17) * PATH_STEPS;
        const [a, b] = [path[Math.floor(place)].at, path[Math.ceil(place)].at];
        const [x, y] = [mix(a[0], b[0], place % 1), mix(a[1], b[1], place % 1)];
        const puff = el(stage, `left:${x - 17}px;top:${y - 17}px;width:34px;height:34px;border-radius:50%;background:#c3c5cc`);
        stage.layer.insertBefore(puff, rocket);
        const frames = [
          { transform: 'scale(.4)', opacity: 0.8 },
          { transform: 'scale(1.7)', opacity: 0 },
        ];
        removeAfter(stage.animate(puff, frames, 650), puff);
      });
    }
    stage.at(850, () => {
      rocket.remove();
      const radius = 150 * size;
      const blast = el(
        stage,
        `left:${to[0] - radius}px;top:${to[1] - radius}px;width:${2 * radius}px;height:${2 * radius}px;border-radius:50%;` +
          'background:radial-gradient(#fff,#ffd34a 30%,#ff7a12 58%,#e0350c00 72%)',
      );
      const frames = [
        { transform: 'scale(.1)', opacity: 1 },
        { transform: 'scale(1.25)', opacity: 0 },
      ];
      removeAfter(stage.animate(blast, frames, 480), blast);
      burst(stage, to, '#ffc62e', { count: 22, distance: 250 * size, ms: 750, size: 18 });
      shake(stage, stage.cards[target], 600, 18);
    });
    stage.loseHearts(target, lives, lost, 920);
  },
};
