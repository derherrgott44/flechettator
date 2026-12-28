import { fr } from '../../i18n/fr';
import { fitText } from '../../ui/fit';
import { element } from '../dom';
import type { SceneInfo } from '../killer-show';
import {
  big,
  boxOf,
  burst,
  CARD_WIDTH,
  child,
  COVER,
  cry,
  dark,
  el,
  fade,
  pop,
  random,
  ring,
  shake,
  standingCopy,
  type SceneStage,
} from './stage';

/**
 * Numéro et nom d'un rival, dans `parent`. `css` : place, largeur, alignement et
 * taille du numéro ; le nom, d'au plus `nameSize` px, est réduit à cette largeur.
 */
function rivalText(stage: SceneStage, player: number, parent: HTMLElement, css: string, nameSize: number): HTMLElement {
  const { name, number } = stage.who(player);
  const label = element('div', '', name);
  const text = child(
    parent,
    `color:#15161a;font-weight:900;line-height:1;white-space:nowrap;${css}`,
    element('div', '', String(number)),
    label,
  );
  // Un peu plus bas que le numéro : un nom long passe sous le titre.
  label.style.cssText = 'margin-top:12px;line-height:1.1';
  fitText(label, nameSize, 14);
  return text;
}

/**
 * Moitié d'écran d'un rival, à sa couleur, avec son numéro et son nom. Elle
 * déborde de l'écran de 960 × 540, pour couvrir une fenêtre d'une autre forme.
 */
function half(stage: SceneStage, player: number, left: boolean): HTMLElement {
  // Bord intérieur en biais, de (570, 0) à (390, 540) sur l'écran.
  const shape = left ? '0 0,860px 0,580px 100%,0 100%' : '279px 0,100% 0,100% 100%,0 100%';
  const box = el(
    stage,
    `left:${left ? -240 : 340}px;top:-150px;width:860px;height:840px;` +
      `background:${stage.who(player).color};clip-path:polygon(${shape})`,
  );
  const place = left ? 'left:300px;text-align:left' : 'left:200px;text-align:right';
  rivalText(stage, player, box, `${place};top:270px;width:360px;font-size:210px`, 64);
  return box;
}

/** Choc VS : deux moitiés d'écran se percutent, « VS » jaillit. */
export const versus: SceneInfo = {
  moment: 'duel',
  ms: 2500,
  fullscreen: true,
  play(stage, { player, target }) {
    for (const [rival, side] of [[player, -1], [target, 1]]) {
      const box = half(stage, rival, side < 0);
      const away = { transform: `translateX(${side * 700}px)` };
      stage.animate(
        box,
        [away, { transform: `translateX(${-side * 14}px)`, offset: 0.8 }, { transform: 'none' }],
        420,
        { easing: 'ease-in' },
      );
      stage.at(2150, () => stage.animate(box, [{ transform: 'none' }, away], 300, { easing: 'ease-in' }));
    }
    stage.at(380, () => {
      const title = big(stage, fr.versus, 210, 160);
      title.style.textShadow = '0 9px 0 #15161a, 0 0 40px #0008';
      pop(stage, title, 320, 4);
      shake(stage, stage.layer, 350);
      burst(stage, [480, 270], '#fff', { count: 20, distance: 330, ms: 700, size: 16 });
      fade(stage, title, 1700, 200);
    });
  },
};

/**
 * Place de la limite entre les deux couleurs, en % de la largeur, tous les 250 ms : aucun ne
 * l'emporte. Assez près du milieu pour ne jamais rogner un nom ni un numéro.
 */
const PUSH = [50, 63, 57, 36, 42, 65, 47, 53, 50];
/** Forme de la moitié gauche quand la limite est au milieu ; son bord est en biais comme celui de la droite. */
const LEFT_SHAPE = 'polygon(0 0,795px 0,645px 100%,0 100%)';

/** Bras de fer : les deux couleurs se poussent, aucune ne cède. */
export const armWrestling: SceneInfo = {
  moment: 'duel',
  ms: 2900,
  fullscreen: true,
  play(stage, { player, target }) {
    const text = 'top:270px;width:300px;text-align:center;font-size:200px';
    const left = el(stage, `${COVER};background:${stage.who(player).color};clip-path:${LEFT_SHAPE}`);
    rivalText(stage, player, left, `left:256px;${text}`, 58);
    // Assez large pour couvrir l'écran même repoussée au plus loin.
    const right = el(
      stage,
      `left:405px;top:-150px;width:1000px;height:840px;background:${stage.who(target).color};` +
        'clip-path:polygon(150px 0,100% 0,100% 100%,0 100%)',
    );
    const rightText = rivalText(stage, target, right, `left:239px;${text}`, 58);
    const sides = [[left, -960], [right, 960]] as const;
    for (const [box, away] of sides) {
      stage.animate(box, [{ transform: `translateX(${away}px)` }, { transform: 'none' }], 300, { easing: 'ease-in' });
    }

    stage.at(320, () => {
      // La gauche, entière, reste dessous : seule la droite bouge. Son texte se
      // déplace à l'inverse, et reste donc en place.
      left.style.clipPath = 'none';
      const slide = (sign: number): Keyframe[] =>
        PUSH.map((x) => ({ transform: `translateX(${sign * (x - 50) * 9.6 || 0}px)` }));
      stage.animate(right, slide(1), 2000, { easing: 'linear' });
      stage.animate(rightText, slide(-1), 2000, { easing: 'linear' });
      const tremble = Array.from({ length: 21 }, (_, i) => ({
        transform: i === 20 ? 'none' : `translate(${random(-5, 5)}px, ${random(-4, 4)}px)`,
      }));
      stage.animate(stage.layer, tremble, 2000, { easing: 'linear' });
    });
    PUSH.slice(0, 8).forEach((x, i) =>
      stage.at(330 + i * 240, () => burst(stage, [x * 9.6, 270], '#fff', { count: 10, distance: 170, ms: 380, size: 11 })),
    );
    // Entre les deux numéros, au-dessus des noms, même quand il surgit.
    stage.at(900, () => cry(stage, fr.duelCry, 120, 'left:0;top:210px;width:960px;color:#fff', 1550, 280, 1.4));
    stage.at(2550, () => {
      left.style.clipPath = LEFT_SHAPE;
      for (const [box, away] of sides) {
        stage.animate(box, [{ transform: 'none' }, { transform: `translateX(${away}px)` }], 300, { easing: 'ease-in' });
      }
    });
  },
};

/** Point où les deux cartes se percutent, et instants de leurs deux chocs (ms). */
const [CLASH_X, CLASH_Y] = [480, 295];
const CLASHES = [1035, 1435];
/** Place d'une carte agrandie 1,2 fois, au moment du choc (px) : une carte plus haute ou plus large y est réduite. */
const [RAM_WIDTH, RAM_HEIGHT] = [CARD_WIDTH, 230];

/**
 * Béliers : les deux cartes se foncent dedans deux fois, puis restent front
 * contre front. Ce sont des copies à la taille exacte des vraies, cachées
 * jusqu'à la fin de la scène ; revenues à leur place, le relais ne se voit pas.
 */
export const rams: SceneInfo = {
  moment: 'duel',
  ms: 2700,
  fullscreen: true,
  play(stage, { player, target }) {
    const night = dark(stage, 0.85);
    for (const [rival, side] of [[player, -1], [target, 1]]) {
      const { width, height } = boxOf(stage, stage.cards[rival]);
      const [x, y] = stage.mid(rival);
      const size = 1.2 * Math.min(1, RAM_WIDTH / width, RAM_HEIGHT / height);
      /** Ce dont une carte réduite s'approche en plus, pour toucher l'autre. */
      const closer = (1.2 * CARD_WIDTH - width * size) / 2;
      const card = standingCopy(stage, rival);
      stage.cards[rival].style.visibility = 'hidden';
      const home = 'translate(0px, 0px) rotate(0deg) scale(1)';
      /** Carte à `distance` px du point de choc, de son côté, penchée de `tilt` degrés. */
      const pose = (offset: number, distance: number, tilt = 0, scale = 1): Keyframe => ({
        transform:
          `translate(${CLASH_X + side * (distance - closer) - x}px, ${CLASH_Y - y}px) ` +
          `rotate(${side * tilt}deg) scale(${size * scale})`,
        offset,
      });
      stage.animate(
        card,
        [
          { transform: home },
          pose(0.16, 300),
          pose(0.26, 330, 8),
          pose(0.33, 178, -6),
          pose(0.45, 290, 6),
          pose(0.52, 330, 10),
          pose(0.59, 178, -8),
          pose(0.7, 250, 4),
          pose(0.78, 215, 0, 1.08),
          pose(0.92, 215, 0, 1.08),
          { transform: home },
        ],
        2600,
        { easing: 'ease-in-out' },
      );
    }
    for (const clash of CLASHES) {
      stage.at(clash, () => {
        burst(stage, [CLASH_X, CLASH_Y], '#ffd23f', { count: 22, distance: 300, ms: 600, size: 16 });
        ring(stage, [CLASH_X, CLASH_Y], '#fff', 230, 400);
      });
    }
    // Effacé quand les cartes repartent : celles du haut passent à cet endroit.
    stage.at(1600, () => cry(stage, fr.faceToFace, 104, 'left:0;top:50px;width:960px;color:#ffd23f', 570));
    fade(stage, night, 2350);
  },
};
