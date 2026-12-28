import { fr } from '../../i18n/fr';
import { fitText } from '../../ui/fit';
import { element } from '../dom';
import type { SceneInfo } from '../killer-show';
import { big, burst, el, fade, pop, shake, type SceneStage } from './stage';

/** Largeur du numéro et du nom d'un rival, dans sa moitié d'écran (px). */
const RIVAL_WIDTH = 360;

/**
 * Moitié d'écran d'un rival, à sa couleur, avec son numéro et son nom. Elle
 * déborde de l'écran de 960 × 540, pour couvrir une fenêtre d'une autre forme.
 */
function half(stage: SceneStage, player: number, left: boolean): HTMLElement {
  const { name, number, color } = stage.who(player);
  const label = element('div', '', name);
  const text = element('div', '', element('div', '', String(number)), label);
  // Bord intérieur en biais, de (570, 0) à (390, 540) sur l'écran.
  const shape = left ? '0 0,860px 0,580px 100%,0 100%' : '279px 0,100% 0,100% 100%,0 100%';
  const box = el(
    stage,
    `left:${left ? -240 : 340}px;top:-150px;width:860px;height:840px;background:${color};clip-path:polygon(${shape})`,
    text,
  );
  text.style.cssText =
    `position:absolute;left:${left ? 300 : 200}px;top:270px;width:${RIVAL_WIDTH}px;` +
    `text-align:${left ? 'left' : 'right'};color:#15161a;font-weight:900;font-size:210px;line-height:1;white-space:nowrap`;
  // Un peu plus bas que le numéro : un nom long passe sous « VS ».
  label.style.cssText = 'margin-top:12px;line-height:1.1';
  fitText(label, 64, 14);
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
