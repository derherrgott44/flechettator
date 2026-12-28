import { fr } from '../../i18n/fr';
import { svgElement } from '../../ui/board';
import { element } from '../dom';
import type { SceneInfo } from '../killer-show';
import {
  KNOCK_OUT_MS,
  allCards,
  boxOf,
  burst,
  dark,
  el,
  fade,
  flyDart,
  knockOut,
  random,
  ring,
  shake,
  standingCopy,
} from './stage';

/** Arrêt du premier rouleau, puis écart entre deux arrêts (ms) : à 6 joueurs, le dernier s'arrête à 3,2 s. */
const FIRST_REEL_MS = 1100;
const REEL_STEP_MS = 420;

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
        `left:${left}px;top:${top}px;width:${step * 1.3}px;height:${step}px;overflow:hidden`,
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
    const box = el(
      stage,
      `left:${x - width / 2}px;top:${y - height / 2}px;width:${width}px;height:${height}px;` +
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
      const to = `translate(${place.centerX - x}px, ${place.centerY - y}px) scale(${place.width / width || 0.2})`;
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
