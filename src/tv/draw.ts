import { fr } from '../i18n/fr';
import { REVEAL_MS, animateDraw } from '../ui/draw';
import { fitText } from '../ui/fit';
import { element } from './dom';
import type { DrawMessage } from './protocol';

/** Taille en dessous de laquelle un nom n'est plus réduit (px). */
const NAME_MIN_PX = 14;

/** Ligne d'un joueur ; `rank` est vide pendant le mélange, sa place reste réservée. */
function drawRow(rank: string, name: string): HTMLElement {
  return element('li', 'tv-draw-row', element('span', 'tv-draw-rank', rank), element('span', 'tv-draw-name', name));
}

/**
 * Affiche dans `container`, qui doit être dans le document, l'étape du tirage
 * au sort annoncée par le téléphone ; renvoie de quoi l'arrêter et la retirer.
 *
 * - `shuffle` : les noms se mélangent au même rythme que sur le téléphone
 *   ({@link animateDraw}), s'arrêtent sur l'ordre tiré et y restent ;
 * - `reveal` : l'ordre de jeu, chaque joueur avec son numéro et la couleur de
 *   `colors` qu'il aura dans la partie, et la barre qui se vide.
 *
 * Aucune suite n'est lancée d'ici : elle vient toujours du téléphone. Si
 * l'utilisateur a demandé à réduire les animations sur cet appareil, l'ordre
 * est affiché dès le début du mélange.
 */
export function showDraw(
  container: HTMLElement,
  { players, order, phase }: DrawMessage,
  colors: readonly string[],
): () => void {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const shuffling = phase === 'shuffle' && !reduced;

  const list = element('ol', `tv-draw-list count-${players.length}`);
  if (shuffling) {
    list.append(...players.map((name) => drawRow('', name)));
  } else {
    order.forEach((player, position) => {
      const row = drawRow(String(position + 1), players[player]);
      row.style.setProperty('--color', colors[position]);
      // Décale l'apparition des couleurs, l'une après l'autre (tv.css).
      row.style.setProperty('--position', String(position));
      list.append(row);
    });
  }
  // Vide pendant le mélange, pour que les lignes ne bougent pas à l'annonce.
  const bar = element('div', 'tv-draw-bar');
  const stage = element(
    'div',
    shuffling ? 'tv-stage tv-draw' : 'tv-stage tv-draw revealed',
    element('h1', '', shuffling ? fr.drawing : fr.playOrder),
    list,
    bar,
  );
  if (!shuffling) {
    const level = element('div', '');
    level.style.animationDuration = `${REVEAL_MS}ms`;
    bar.append(level);
  }
  container.append(stage);
  for (const name of list.querySelectorAll<HTMLElement>('.tv-draw-name')) {
    // Taille prévue par le CSS, selon le nombre de joueurs.
    fitText(name, parseFloat(getComputedStyle(name).fontSize), NAME_MIN_PX);
  }

  const stopped = new AbortController();
  if (shuffling) void animateDraw(list, order, stopped.signal);
  return () => {
    stopped.abort();
    stage.remove();
  };
}
