import { fr } from '../i18n/fr';
import { drawKillerNumbers } from '../killer/engine';
import type { KillerSettings } from '../killer/types';
import { publishNumbers } from '../tv/publish';
import { showReveal } from './draw';
import { fitText } from './fit';
import { rollNumbers } from './killer-effects';
import { PLAYER_COLORS } from './player-colors';

/** Durée d'affichage des numéros tirés avant le début de la partie (ms). */
export const NUMBERS_MS = 4000;
/**
 * Délai avant qu'un toucher ferme l'annonce (ms) : un double toucher sur
 * « Commencer » ou sur l'annonce de l'ordre ne doit pas la fermer sans qu'on
 * l'ait lue.
 */
const TOUCH_DELAY_MS = 300;

/**
 * Tire au sort le numéro de chaque joueur d'une partie de Killer et l'annonce,
 * sur l'écran relié et en plein écran dans `container` : une ligne par joueur
 * (« Tom → 8 »), à sa couleur. Les numéros défilent puis s'arrêtent un par un ;
 * un toucher pendant ce temps les montre tous, le suivant ferme. Sert à la préparation et à « Rejouer ».
 *
 * `players` : noms nettoyés (`normalizeNames`), dans l'ordre de jeu ;
 * `settings` n'est que transmis à l'écran relié.
 *
 * Se résout avec les numéros, dans l'ordre de `players`, après
 * {@link NUMBERS_MS} ms ou dès qu'on touche le panneau, numéros arrêtés (sauf pendant les
 * {@link TOUCH_DELAY_MS} premières ms) ; avec `null` si l'écran a été quitté
 * entre-temps : l'appelant ne doit alors pas lancer la partie.
 */
export async function announceNumbers(
  container: HTMLElement,
  players: string[],
  settings: KillerSettings,
): Promise<number[] | null> {
  const numbers = drawKillerNumbers(players.length);
  const list = document.createElement('ol');
  list.className = 'numbers-reveal';
  players.forEach((name, i) => {
    const item = document.createElement('li');
    item.style.setProperty('--color', PLAYER_COLORS[i]);
    for (const text of [name, ' → ', String(numbers[i])]) {
      const part = document.createElement('span');
      part.textContent = text;
      item.append(part);
    }
    list.append(item);
  });
  publishNumbers({ players, numbers, settings });
  let stopRolling = (): boolean => false;
  const closed = showReveal(container, fr.killerNumbers, list, NUMBERS_MS, TOUCH_DELAY_MS, () => stopRolling());
  // Même taille pour toutes les lignes : celle de la feuille de style, réduite
  // jusqu'à ce que le nom le plus long et son numéro tiennent sur une ligne.
  fitText(list, parseFloat(getComputedStyle(list).fontSize));
  stopRolling = rollNumbers([...list.querySelectorAll<HTMLElement>('li span:last-child')]);
  return (await closed) ? numbers : null;
}
