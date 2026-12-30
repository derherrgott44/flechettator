import { fr } from '../i18n/fr';
import { startLivesOf } from '../killer/engine';
import type { KillerSettings, KillerState } from '../killer/types';
import { PLAYER_COLORS } from '../ui/player-colors';
import { element } from './dom';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Cœur d'une vie (34 × 34). */
export const HEART = { box: '0 0 34 34', path: 'M17 31C6 23 1 17 1 10A8.5 8.5 0 0 1 17 6A8.5 8.5 0 0 1 33 10C33 17 28 23 17 31Z' };

/** Vies en cœurs : `count` au départ, dont `kept` restantes, les autres marquées perdues. */
function hearts(count: number, kept: number): HTMLElement {
  const list = element('div', 'tv-hearts');
  for (let i = 0; i < count; i++) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', HEART.box);
    svg.setAttribute('class', i < kept ? 'tv-heart' : 'tv-heart lost');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', HEART.path);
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
 * (numéro, nom, vies en cœurs). Le joueur actif (`.current`) est mis en
 * avant, sans ses fléchettes restantes : les ratées ne sont pas saisies. Un
 * Killer (`.killer`) a son étiquette ; un éliminé (`.out`) garde sa place, avec
 * « K.O. » au lieu de ses cœurs.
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
      shownIf(!out, hearts(startLivesOf(settings, player), lives)),
      shownIf(out, element('div', 'tv-ko', fr.knockedOut)),
      shownIf(killer && !out, element('div', 'tv-card-sign', fr.killerSign)),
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
