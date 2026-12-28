import { fr } from '../i18n/fr';
import type { KillerSettings, KillerState } from '../killer/types';
import { PLAYER_COLORS } from '../ui/player-colors';
import { element } from './dom';

/** Nombre de fléchettes d'une volée. */
const DARTS_PER_VOLLEY = 3;

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Cœur d'une vie (34 × 34). */
export const HEART = { box: '0 0 34 34', path: 'M17 31C6 23 1 17 1 10A8.5 8.5 0 0 1 17 6A8.5 8.5 0 0 1 33 10C33 17 28 23 17 31Z' };
/** Fléchette pointe en bas (24 × 60) : ailette, tige, fût, puis pointe. */
const DART = { box: '0 0 24 60', path: 'M12 6L22 0V13L13.5 20V25H16V44H13.5L12 60L10.5 44H8V25H10.5V20L2 13V0Z' };

/**
 * `count` dessins identiques dans un élément de classe `className` ; `mark`
 * marque ceux à partir du rang `kept` (vies perdues, fléchettes lancées).
 */
function icons(
  className: string,
  shape: { box: string; path: string },
  item: string,
  { count, kept, mark }: { count: number; kept: number; mark: string },
): HTMLElement {
  const list = element('div', className);
  for (let i = 0; i < count; i++) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', shape.box);
    svg.setAttribute('class', i < kept ? item : `${item} ${mark}`);
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', shape.path);
    svg.append(path);
    list.append(svg);
  }
  return list;
}

/** Cache `el` sans le retirer : la structure de la carte ne change pas. */
function shownIf(visible: boolean, el: HTMLElement): HTMLElement {
  el.hidden = !visible;
  return el;
}

/**
 * Partie de Killer : une carte par joueur, dans l'ordre de jeu et à sa couleur
 * (numéro, nom, vies en cœurs). Le joueur actif (`.current`) a en plus ses
 * fléchettes restantes, un Killer (`.killer`) son étiquette ; un éliminé
 * (`.out`) garde sa place, avec « K.O. » au lieu de ses cœurs.
 *
 * Toutes les cartes ont les mêmes éléments quel que soit l'état, au besoin
 * cachés (`hidden`) : l'écran passe d'un état à l'autre sans les recréer, et les
 * animations y retrouvent leurs repères.
 *
 * `state.current` hors des joueurs (-1) : aucun joueur actif, pour l'annonce
 * des numéros.
 */
export function killerBody(players: readonly string[], state: KillerState, settings: KillerSettings): HTMLElement {
  const cards = players.map((name, player) => {
    const { number, lives, killer } = state.players[player];
    const current = player === state.current;
    const out = lives === 0;
    const card = element(
      'div',
      'tv-card',
      element('div', 'tv-card-number', String(number)),
      element('div', 'tv-name', name),
      shownIf(!out, icons('tv-hearts', HEART, 'tv-heart', { count: settings.lives, kept: lives, mark: 'lost' })),
      shownIf(out, element('div', 'tv-ko', fr.knockedOut)),
      shownIf(killer && !out, element('div', 'tv-card-sign', fr.killerSign)),
      shownIf(
        current,
        icons('tv-card-darts', DART, 'tv-card-dart', {
          count: DARTS_PER_VOLLEY,
          kept: DARTS_PER_VOLLEY - state.darts,
          mark: 'thrown',
        }),
      ),
    );
    card.dataset.player = String(player);
    card.style.setProperty('--color', PLAYER_COLORS[player]);
    card.classList.toggle('current', current);
    card.classList.toggle('killer', killer);
    card.classList.toggle('out', out);
    return card;
  });
  return element('div', `tv-killer count-${players.length}`, ...cards);
}
