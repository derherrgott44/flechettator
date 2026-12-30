import { fr } from '../i18n/fr';
import type { GameKind } from '../storage';
import { fitText } from '../ui/fit';
import { PLAYER_COLORS } from '../ui/player-colors';
import { element } from './dom';
import { santaHat, snowcap } from './noel';
import type { SetupMessage } from './protocol';

/** Affiche de la partie en préparation. */
export interface Poster {
  el: HTMLElement;
  /** Passe à l'état `message` : seul ce qui change bouge. À appeler une fois `el` dans la page. */
  update(message: SetupMessage): void;
}

/** Jeux de l'affiche, dans l'ordre du sélecteur du téléphone. */
const GAMES: readonly [GameKind, string][] = [
  ['x01', fr.gameX01],
  ['cricket', fr.gameCricket],
  ['killer', fr.gameKiller],
  ['clock', fr.gameClock],
];

/** Place des cartes des joueurs (px) : zone, écart entre deux cartes et hauteur maximale. */
const AREA_WIDTH = 908;
const AREA_HEIGHT = 238;
const GAP = 12;
const MAX_CARD_HEIGHT = 113;
/** Police d'un nom, de la plus grande à la plus petite (px). */
const NAME_MAX_PX = 48;
const NAME_MIN_PX = 14;

/** Carte d'un joueur, gardée tant qu'il est là pour glisser quand l'ordre change. */
interface Card {
  el: HTMLElement;
  label: HTMLElement;
  name: string;
}

/**
 * Carte de chaque joueur de `names` parmi `cards`, `null` s'il en faut une
 * nouvelle. Un nom déjà affiché garde sa carte, où qu'il aille ; les autres
 * (nom en cours de frappe, pas encore saisi) prennent celle de leur place, ou à
 * défaut une carte libre.
 */
function matchCards(cards: readonly Card[], names: readonly string[]): (Card | null)[] {
  const free = new Set(cards);
  const take = (card: Card | undefined): Card | null => {
    if (!card || !free.delete(card)) return null;
    return card;
  };
  const kept = names.map((name, i) => {
    if (name === '') return null;
    return take(cards[i]?.name === name ? cards[i] : [...free].find((card) => card.name === name));
  });
  const placed = kept.map((card, i) => card ?? take(cards[i]));
  return placed.map((card) => card ?? take([...free][0]));
}

/**
 * Crée l'affiche, avec `logo` dans son en-tête : les jeux, dont celui
 * choisi en surbrillance, ses réglages, et une carte par joueur à sa couleur.
 * Tout bouge par `transform`, pour rester fluide sur un Fire Stick. Avec
 * `noel`, de la neige est posée sur les jeux et un bonnet suit celui choisi.
 */
export function createPoster(logo: HTMLElement, noel: boolean): Poster {
  const light = element('div', 'tv-setup-light');
  /** Porte le bonnet : suit la surbrillance, mais devant la neige des jeux. */
  const hatSpot = element('div', 'tv-setup-light hat');
  const games = GAMES.map(([, title]) => element('div', 'tv-setup-game', title));
  const options = element('div', 'tv-setup-options');
  const area = element('div', 'tv-setup-players');
  let cards: Card[] = [];
  if (noel) {
    hatSpot.append(santaHat());
    for (const game of games) {
      const cap = snowcap();
      // Prévue pour la grille du Cricket : coupée à la largeur du jeu, pas réduite.
      cap.setAttribute('preserveAspectRatio', 'xMinYMin slice');
      game.append(cap);
    }
  }

  const newCard = (): Card => {
    const label = element('div', 'tv-setup-name');
    const el = element('div', 'tv-setup-card', element('div', 'tv-setup-face', label));
    return { el, label, name: '' };
  };

  const updatePlayers = (names: readonly string[]): void => {
    const count = names.length;
    const columns = count > 4 ? 3 : count === 4 ? 2 : count;
    const rows = Math.ceil(count / columns);
    const width = (AREA_WIDTH - GAP * (columns - 1)) / columns;
    const height = Math.min(MAX_CARD_HEIGHT, (AREA_HEIGHT - GAP * (rows - 1)) / rows);
    const next = matchCards(cards, names).map((card) => card ?? newCard());
    for (const card of cards) if (!next.includes(card)) card.el.remove();
    next.forEach((card, i) => {
      const { el, label } = card;
      const x = (i % columns) * (width + GAP);
      const y = Math.floor(i / columns) * (height + GAP);
      card.name = names[i];
      el.style.width = `${width}px`;
      el.style.height = `${height}px`;
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.setProperty('--color', PLAYER_COLORS[i]);
      el.classList.toggle('empty', names[i] === '');
      label.textContent = names[i] || fr.tvPlayer(i + 1);
      // Déjà dans la page, une carte n'est pas déplacée : la réinsérer couperait son glissement.
      if (!el.isConnected) area.append(el);
      fitText(label, NAME_MAX_PX, NAME_MIN_PX);
    });
    cards = next;
  };

  return {
    el: element(
      'div',
      'tv-stage tv-setup',
      element('header', 'tv-header', element('div', 'tv-game', fr.tvNextGame), logo),
      element('div', 'tv-setup-games', light, ...games, ...(noel ? [hatSpot] : [])),
      options,
      area,
    ),
    update(message) {
      const chosen = GAMES.findIndex(([kind]) => kind === message.kind);
      for (const el of [light, hatSpot]) el.style.setProperty('--at', String(chosen));
      games.forEach((game, i) => game.classList.toggle('on', i === chosen));
      const before = [...options.children].map((tag) => tag.textContent);
      if (before.join('\n') !== message.options.join('\n')) {
        options.replaceChildren(
          ...message.options.map((text, i) => element('div', before[i] === text ? 'tv-tag' : 'tv-tag new', text)),
        );
      }
      updatePlayers(message.players);
    },
  };
}
