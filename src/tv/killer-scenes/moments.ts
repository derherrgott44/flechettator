import { fr } from '../../i18n/fr';
import { svgElement } from '../../ui/board';
import { element } from '../dom';
import type { Point } from '../effects';
import type { SceneInfo } from '../killer-show';
import {
  KNOCK_OUT_MS,
  allCards,
  bolt,
  boxOf,
  burst,
  cardScale,
  cry,
  dark,
  el,
  fade,
  flyDart,
  knockOut,
  random,
  removeAfter,
  ring,
  say,
  shake,
  standingCopy,
  svg,
} from './stage';

/** Arrêt du premier rouleau, puis écart entre deux arrêts (ms) : à 6 joueurs, le dernier s'arrête à 3,2 s. */
const FIRST_REEL_MS = 1100;
const REEL_STEP_MS = 420;
/** Hauteur visible d'un rouleau, en part de celle d'une ligne. */
const REEL_WINDOW = 0.92;

/**
 * Machine à sous : les numéros défilent et s'arrêtent un par un. Le vrai numéro
 * de chaque carte reste caché jusqu'à l'arrêt de son rouleau, qui finit
 * exactement à sa place.
 */
export const slotMachine: SceneInfo = {
  moment: 'draw',
  ms: 4000,
  fullscreen: true,
  play(stage) {
    // Toutes les mesures avant le premier ajout.
    const numbers = stage.cards.map((card) => card.querySelector<HTMLElement>('.tv-card-number')!);
    const boxes = numbers.map((number) => boxOf(stage, number));
    const radii = stage.cards.map((card) => boxOf(stage, card).width * 0.58);
    stage.cards.forEach((card, player) => {
      const { number, color } = stage.who(player);
      const { left, top, height: step } = boxes[player];
      const values = Array.from({ length: 12 + player * 4 }, () => Math.floor(random(1, 21)));
      const strip = element('div', '', [...values, number].join('\n'));
      strip.style.cssText = `font-size:${step}px;line-height:${step}px;font-weight:900;white-space:pre;will-change:transform`;
      const reel = el(
        stage,
        // Un peu moins haut que la ligne : les chiffres qui défilent ne mordent pas sur le nom.
        `left:${left}px;top:${top}px;width:${step * 1.3}px;height:${step * REEL_WINDOW}px;overflow:hidden`,
        strip,
      );
      numbers[player].style.opacity = '0';
      const end = -values.length * step;
      const stopMs = FIRST_REEL_MS + player * REEL_STEP_MS;
      stage.animate(
        strip,
        [
          { transform: 'none' },
          { transform: `translateY(${end - step * 0.13}px)`, offset: 0.93 },
          { transform: `translateY(${end}px)` },
        ],
        stopMs,
        { easing: 'cubic-bezier(.2,.3,.3,1)' },
      );
      stage.at(stopMs, () => {
        reel.remove();
        numbers[player].style.opacity = '';
        stage.animate(card, [{ transform: 'scale(1.07)' }, { transform: 'none' }], 250);
        ring(stage, stage.mid(player), color, radii[player]);
      });
    });
  },
};

/** Tampon : « KILLER » s'abat sur la carte, puis se range à la place de l'étiquette. */
export const stamp: SceneInfo = {
  moment: 'killer',
  ms: 1500,
  fullscreen: true,
  play(stage, { player }) {
    const [x, y] = stage.mid(player);
    const sign = stage.cards[player].querySelector<HTMLElement>('.tv-card-sign')!;
    // L'étiquette n'est affichée qu'avec l'état suivant : montrée le temps de la mesurer.
    sign.hidden = false;
    const place = boxOf(stage, sign);
    const card = boxOf(stage, stage.cards[player]);
    const signSize = getComputedStyle(sign).fontSize;
    sign.hidden = true;

    // Agrandi sur les cartes les plus grandes (à 2 joueurs), sans en dépasser la largeur.
    const size = Math.max(1, Math.min(card.width / 380, card.height / 210));
    const [width, height] = [380 * size, 110 * size];
    // Penché, il déborde des cartes du bord : décalé pour rester entier à l'écran.
    const margin = (width + height * 0.2) / 2 + 4;
    const boxX = Math.min(960 - margin, Math.max(margin, x));
    const box = el(
      stage,
      `left:${boxX - width / 2}px;top:${y - height / 2}px;width:${width}px;height:${height}px;` +
        `border:${12 * size}px solid #e0102a;border-radius:14px;color:#e0102a;background:#fffffff0;` +
        `font-size:${88 * size}px;line-height:${86 * size}px;font-weight:900;text-align:center;` +
        'text-transform:uppercase;white-space:nowrap',
      fr.killerSign,
    );
    const landed = { transform: 'rotate(-12deg)', opacity: 1 };
    stage.animate(box, [{ transform: 'scale(4.5) rotate(-30deg)', opacity: 0 }, landed], 260, {
      easing: 'cubic-bezier(.6,0,1,.6)',
    });
    stage.at(260, () => {
      const label = element('div', 'tv-card-sign', fr.killerSign);
      label.style.cssText = `left:${place.left}px;top:${place.top}px;right:auto;font-size:${signSize}`;
      stage.layer.insertBefore(label, box);
      shake(stage, allCards(stage), 420, 14);
      ring(stage, [x, y], '#e0102a', 260);
      burst(stage, [x, y], '#e0102a', { count: 18, distance: 240, ms: 650, size: 14 });
    });
    stage.at(1150, () => {
      const to = `translate(${place.centerX - boxX}px, ${place.centerY - y}px) scale(${place.width / width || 0.2})`;
      stage.animate(box, [landed, { transform: to, opacity: 0 }], 300);
    });
  },
};

/** Sonné : la fléchette retombe sur sa propre carte, qui vacille sous des étoiles. */
export const dizzy: SceneInfo = {
  moment: 'self',
  ms: 1900,
  fullscreen: false,
  play(stage, { player, lost, lives }) {
    const card = stage.cards[player];
    const [x] = stage.mid(player);
    const { top, width } = boxOf(stage, card);
    const hit = top + 25;
    const flying = flyDart(stage, stage.who(player).color, [x + 30, -60], [x, hit], 300);
    stage.at(300, () => {
      flying.remove();
      ring(stage, [x, hit], '#fff', 90);
      stage.animate(
        card,
        [0, -9, 8, -6, 5, -3, 0].map((tilt) => ({ transform: `rotate(${tilt}deg) translateY(${Math.abs(tilt)}px)` })),
        1400,
        { easing: 'ease-in-out' },
      );
      const count = 6;
      for (let i = 0; i < count; i++) {
        const box = el(stage, `left:${x - 24}px;top:${hit - 50}px;font-size:46px;line-height:1;color:#ffd23f`, '★');
        // Deux tours d'une ellipse vue de côté : l'étoile grossit en passant devant.
        const frames = Array.from({ length: 21 }, (_, j) => {
          const angle = (j / 20) * 4 * Math.PI + (i / count) * 2 * Math.PI;
          const [dx, dy] = [Math.cos(angle) * width * 0.475, Math.sin(angle) * 34];
          return {
            transform: `translate(${dx}px, ${dy}px) scale(${0.8 + 0.35 * Math.sin(angle)})`,
            opacity: j > 18 ? 0 : 1,
          };
        });
        stage.animate(box, frames, 1400, { easing: 'linear' });
      }
    });
    stage.loseHearts(player, lives, lost, 420);
  },
};

/** Décharges du Court-circuit, une toutes les 100 ms. */
const SHOCKS = 9;
/**
 * Décharges pendant lesquelles la carte est en négatif : deux passages en tout,
 * jamais plus. Au-delà de 3 flashs par seconde, une grande surface qui clignote
 * est dangereuse pour une personne photosensible.
 */
const NEGATIVE_SHOCKS = [0, 1, 5, 6];

/** Court-circuit : la carte s'électrocute, passe deux fois en négatif, puis fume. */
export const shortCircuit: SceneInfo = {
  moment: 'self',
  ms: 1700,
  fullscreen: false,
  play(stage, { player, lost, lives }) {
    const card = stage.cards[player];
    const [x, y] = stage.mid(player);
    const { left, top, width, height } = boxOf(stage, card);
    /** Point au hasard sur la carte ou juste à côté. */
    const spot = (): Point => [left + random(-20, width + 20), top + random(-20, height + 20)];
    for (let i = 0; i < SHOCKS; i++) {
      stage.at(100 + i * 100, () => {
        card.style.filter = NEGATIVE_SHOCKS.includes(i) ? 'invert(1)' : '';
        const arcs = Array.from({ length: 3 }, () => {
          const d = bolt(spot(), spot(), 7, 24);
          return `<path d="${d}" stroke="#ffe98a" stroke-width="8"/><path d="${d}" stroke="#fff" stroke-width="3"/>`;
        });
        const sparkle = svg(stage, `<g fill="none" stroke-linejoin="round">${arcs.join('')}</g>`);
        const blink = stage.animate(sparkle, [{ opacity: 1 }, { opacity: 0 }], 130, { easing: 'steps(2)' });
        removeAfter(blink, sparkle);
        const jolt = `translate(${random(-9, 9)}px, ${random(-7, 7)}px) rotate(${random(-3, 3)}deg)`;
        stage.animate(card, [{ transform: jolt }, { transform: 'none' }], 95);
      });
    }
    stage.at(1000, () => {
      for (let i = 0; i < 7; i++) {
        const puff = el(
          stage,
          `left:${left + width * (0.1 + i * 0.122)}px;top:${top - 10}px;width:40px;height:40px;` +
            'border-radius:50%;background:#8d929d',
        );
        const frames = [
          { transform: 'scale(.3)', opacity: 0.8 },
          { transform: `translate(${random(-20, 20)}px, -90px) scale(1.7)`, opacity: 0 },
        ];
        removeAfter(stage.animate(puff, frames, 650), puff);
      }
      cry(stage, fr.zap, 76, `left:${x - 200}px;top:${y - 45}px;width:400px;color:#ffe98a`, 430, 160, 1.5);
    });
    stage.loseHearts(player, lives, lost, 1020);
  },
};

/** Fissures puis morceaux de la carte, en % de sa largeur et de sa hauteur. */
const CRACKS = [
  '51 0,44 23,58 42,41 62,54 81,48 100',
  '58 42,82 33,100 48',
  '41 62,20 56,0 71',
].map((line) => line.split(',').map((point) => point.split(' ').map(Number)));
const PIECES = [
  '0 0,51% 0,44% 23%,58% 42%,41% 62%,20% 56%,0 71%',
  '51% 0,100% 0,100% 48%,82% 33%,58% 42%,44% 23%',
  '0 71%,20% 56%,41% 62%,54% 81%,48% 100%,0 100%',
  '58% 42%,82% 33%,100% 48%,100% 100%,48% 100%,54% 81%,41% 62%',
];

/** Carte brisée : elle se fissure, tombe en morceaux, puis « K.O. ». */
export const shatter: SceneInfo = {
  moment: 'out',
  ms: 2600 + KNOCK_OUT_MS,
  fullscreen: true,
  play(stage, { target }) {
    const card = stage.cards[target];
    const { left, top, width, height } = boxOf(stage, card);
    const night = dark(stage, 0.8);
    const copy = standingCopy(stage, target);
    card.style.visibility = 'hidden';

    const d = CRACKS.map((line) => `M${line.map(([x, y]) => `${(x * width) / 100} ${(y * height) / 100}`).join('L')}`);
    const cracks = svgElement('path', { d: d.join(''), pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1 });
    const drawing = svgElement('svg', { width, height, fill: 'none', stroke: '#fff', 'stroke-width': 5 });
    drawing.append(cracks);
    const cracked = el(stage, `left:${left}px;top:${top}px`, drawing);
    stage.animate(cracks, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 450, { delay: 350 });
    stage.at(300, () => shake(stage, copy, 500, 7));

    stage.at(950, () => {
      cracked.remove();
      copy.remove();
      const fall = Math.max(420, 640 - top);
      PIECES.forEach((shape, i) => {
        const piece = copy.cloneNode(true) as HTMLElement;
        piece.style.clipPath = `polygon(${shape})`;
        stage.layer.append(piece);
        const side = i % 2 ? 1 : -1;
        stage.animate(
          piece,
          [
            { transform: 'none' },
            { transform: `translate(${side * 18}px, -14px) rotate(${side * 4}deg)`, offset: 0.2 },
            { transform: `translate(${side * 110}px, ${fall}px) rotate(${side * random(35, 80)}deg)` },
          ],
          1000,
          { easing: 'ease-in' },
        );
      });
    });
    stage.at(2150, () => {
      card.style.visibility = '';
    });
    fade(stage, night, 2200);
    stage.at(2600, () => knockOut(stage, target));
  },
};

/** Pente du coup de sabre, qui monte vers la droite (degrés). */
const CUT_TILT = 24;

/** Coup de sabre : un trait de lumière, la carte glisse en deux, puis « K.O. ». */
export const katana: SceneInfo = {
  moment: 'out',
  ms: 2500 + KNOCK_OUT_MS,
  fullscreen: true,
  play(stage, { target }) {
    const card = stage.cards[target];
    const [x, y] = stage.mid(target);
    const { width, height } = boxOf(stage, card);
    const size = cardScale(stage, target);
    const night = dark(stage, 0.92, 150);
    const copy = standingCopy(stage, target);
    card.style.visibility = 'hidden';

    const length = 1040 * size;
    const streak = el(
      stage,
      `left:${x - length / 2}px;top:${y - 4}px;width:${length}px;height:9px;border-radius:50%;` +
        'background:linear-gradient(90deg,#fff0,#fff,#fff0)',
    );
    const pose = (stretch: number, thickness: number): string =>
      `rotate(${-CUT_TILT}deg) scale(${stretch}, ${thickness})`;
    const slash = stage.animate(
      streak,
      [
        { transform: pose(0, 1), opacity: 1 },
        { transform: pose(1, 1), opacity: 1, offset: 0.4 },
        { transform: pose(1, 0), opacity: 0 },
      ],
      420,
      { delay: 600 },
    );
    removeAfter(slash, streak);

    stage.at(1250, () => {
      copy.remove();
      // La coupe suit le trait : hauteur à gauche et à droite, en % de la carte.
      const rise = ((Math.tan((CUT_TILT * Math.PI) / 180) * width) / 2 / height) * 100 || 0;
      const [low, high] = [50 + rise, 50 - rise];
      const halves = [
        { shape: `0 0,100% 0,100% ${high}%,0 ${low}%`, side: 1, fall: -40 },
        { shape: `0 ${low}%,100% ${high}%,100% 100%,0 100%`, side: -1, fall: 60 },
      ];
      for (const { shape, side, fall } of halves) {
        const piece = copy.cloneNode(true) as HTMLElement;
        piece.style.clipPath = `polygon(${shape})`;
        stage.layer.append(piece);
        stage.animate(
          piece,
          [
            { transform: 'none' },
            { transform: `translate(${side * 34 * size}px, ${side * -14 * size}px)`, offset: 0.45 },
            { transform: `translate(${side * 150 * size}px, ${fall * size}px) rotate(${side * 12}deg)`, opacity: 0 },
          ],
          1000,
        );
      }
      // Du côté de l'écran que la carte laisse libre.
      say(stage, fr.katanaCut, 120, y < 260 ? 360 : 70, '#fff', 800);
    });
    stage.at(2250, () => {
      card.style.visibility = '';
    });
    fade(stage, night, 2200);
    stage.at(2500, () => knockOut(stage, target));
  },
};
