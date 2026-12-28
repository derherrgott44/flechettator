import type { SceneInfo } from '../killer-show';
import { fade, flyDart, ring, shake } from './stage';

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
