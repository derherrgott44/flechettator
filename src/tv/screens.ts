import { computeState, isDeadTarget } from '../cricket/engine';
import { USUAL_CLOSE, markPaths, type MarkShape } from '../cricket/marks';
import { BULL, type GameState, type Mark } from '../cricket/types';
import { fr } from '../i18n/fr';
import { applyNoel, isNoelSeason } from '../noel';
import { computeKiller, isKillerHit, ranking } from '../killer/engine';
import type { KillerState } from '../killer/types';
import { isClockDart } from '../clock/engine';
import type { ClockState } from '../clock/types';
import { SCHEMA_VERSION, type SavedClock, type SavedCricket, type SavedGame, type SavedKiller, type SavedX01 } from '../storage';
import { fitText } from '../ui/fit';
import { type Highlight, clockHighlights, killerHighlights, x01Highlights } from '../ui/highlights';
import { PLAYER_COLORS } from '../ui/player-colors';
import { praiseFor, showVolley, volleyMessageMs } from '../ui/volley-effects';
import { formatAverage } from '../ui/x01-game';
import { MAX_VOLLEY, computeX01, isValidDart } from '../x01/engine';
import { finishLabel, suggestFinishes } from '../x01/finish';
import type { Dart, X01State } from '../x01/types';
import { celebrate, pickCelebration } from './celebrations';
import { blinkZone, clockBody, clockState, playNoon } from './clock';
import { element } from './dom';
import { showDraw } from './draw';
import { canAnimate, landingSpot, throwDart, traceMark } from './effects';
import { killerBody } from './killer';
import { cuesFor, loadScenes, playShow, scenesMissing, type Cue, type Scenes } from './killer-show';
import { noelDecor, snowcap, wreath } from './noel';
import type { DrawMessage, NumbersMessage, SetupMessage, StateMessage } from './protocol';
import { armReload, disarmReload } from './reload';
import { createPoster, type Poster } from './setup-poster';
import { targetSvg } from './target';

/**
 * État de la liaison : aucun téléphone (`waiting`), relié, perdu, service de
 * mise en relation injoignable (`offline`) ou versions incompatibles (`outdated`).
 */
export type LinkState = 'waiting' | 'connected' | 'lost' | 'offline' | 'outdated';

/** Écran de la télé, piloté par la liaison. */
export interface TvScreen {
  /** Code à saisir sur le téléphone, montré sur l'écran d'attente. */
  setCode(code: string): void;
  setLink(link: LinkState): void;
  /** Affiche l'état reçu du téléphone ; `live` anime la saisie, le message de volée et la victoire. */
  show(message: StateMessage): void;
  /** Affiche l'étape du tirage au sort, à la place de tout le reste, jusqu'au prochain état. */
  draw(message: DrawMessage): void;
  /** Affiche les numéros tirés pour une partie de Killer, à la place de tout le reste, jusqu'au prochain état. */
  numbers(message: NumbersMessage): void;
  /** Affiche la partie en préparation, mise à jour sur place, jusqu'au prochain état ou tirage. */
  setup(message: SetupMessage): void;
}

/** Dimensions pour lesquelles les écrans sont dessinés (px CSS du Fire Stick). */
const DESIGN_WIDTH = 960;
const DESIGN_HEIGHT = 540;
/** Nombre de fléchettes d'une volée. */
const DARTS_PER_VOLLEY = 3;
/** Tour de l'horloge : temps entre l'impact et le passage de la couleur au numéro suivant (ms). */
const CLOCK_SETTLE_MS = 900;
/** Dernier numéro du Tour de l'horloge avant la bulle. */
const LAST_NUMBER = 20;
/** Taille en dessous de laquelle un texte ajusté n'est plus réduit (px). */
const MIN_FONT_PX = 14;
/** Un score plus long que ce nombre de chiffres est écrit plus petit. */
const USUAL_DIGITS = 3;

const SVG_NS = 'http://www.w3.org/2000/svg';
/** Marque d'une case de Cricket (40 × 40). */
const MARK_SHAPE: MarkShape = {
  strokes: ['M11 29L29 11', 'M11 11L29 29'],
  ring: 'M3 20A17 17 0 1 1 37 20A17 17 0 1 1 3 20Z',
  center: 20,
  radius: 17,
};

function logo(): HTMLElement {
  const img = document.createElement('img');
  img.className = 'tv-logo';
  img.src = `${import.meta.env.BASE_URL}icons/logo.svg`;
  img.alt = fr.appName;
  return img;
}

/** Indicateur de session : la page a déjà été rechargée pour retrouver les animations du Killer. */
const SCENES_RELOADED_KEY = 'flechettator.tvReloadedScenes';

/** Jeu et variante de la partie, affichés en haut de l'écran. */
function gameTitle(game: SavedGame): { title: string; tags: string[] } {
  if (game.game === 'cricket') {
    const cutThroat = game.variant === 'cutthroat';
    return {
      title: fr.gameCricket,
      tags: [
        ...(cutThroat ? [fr.variantCutThroat, fr.tvLowestWins] : [fr.variantStandard]),
        ...(game.closes ? [fr.handicap] : []),
      ],
    };
  }
  if (game.game === 'killer') {
    const { lives, doublesOnly, startLives } = game.settings;
    return {
      title: fr.gameKiller,
      tags: [
        fr.livesLeft(lives),
        ...(doublesOnly ? [fr.killerDoublesOnly] : []),
        ...(startLives ? [fr.handicap] : []),
      ],
    };
  }
  if (game.game === 'clock') {
    const { fast, bull, starts } = game.settings;
    return {
      title: fr.gameClockFull,
      tags: [
        ...(fast ? [fr.tvClockFast] : []),
        ...(bull ? [fr.tvClockBull] : []),
        ...(starts ? [fr.handicap] : []),
      ],
    };
  }
  const { start, doubleIn, doubleOut, starts } = game.settings;
  return {
    title: String(start),
    tags: [
      ...(doubleIn ? [fr.doubleIn] : []),
      ...(doubleOut ? [fr.doubleOut] : []),
      ...(starts ? [fr.handicap] : []),
    ],
  };
}

/** Ligne d'un joueur, à sa couleur ; `className` complète la classe commune. */
function playerRow(player: number, className = ''): HTMLElement {
  const row = element('div', `tv-player ${className}`.trim());
  row.dataset.player = String(player);
  row.style.setProperty('--color', PLAYER_COLORS[player]);
  return row;
}

function scoreElement(score: number): HTMLElement {
  const long = String(score).length > USUAL_DIGITS;
  return element('div', long ? 'tv-score long' : 'tv-score', String(score));
}

/** Information sous un nom : libellé éventuel puis valeur en gras. */
function infoItem(label: string, value: string): HTMLElement {
  return element('span', '', ...(label ? [`${label} `] : []), element('b', '', value));
}

/**
 * Ce qui est écrit sous le nom d'un joueur de 301 / 501. En cours : ses
 * fléchettes déjà lancées, sinon sa moyenne. Les autres : dernière volée et
 * moyenne. Pas encore ouvert (entrée double) : la mention remplace la moyenne.
 */
function x01Info(state: X01State, player: number): HTMLElement[] {
  const p = state.players[player];
  const current = player === state.current;
  const items: HTMLElement[] = [];
  if (current && state.darts.length > 0) {
    items.push(infoItem('', state.darts.map((d) => finishLabel([d])).join(' · ')));
  } else if (p.opened) {
    if (!current && p.lastVolley) {
      items.push(infoItem(fr.lastVolley, p.lastVolley.bust ? fr.lastVolleyBust : String(p.lastVolley.points)));
    }
    items.push(infoItem(fr.average, formatAverage(p)));
  }
  if (!p.opened) items.push(element('span', '', fr.notOpened));
  return items;
}

function x01State(game: SavedX01): X01State {
  return computeX01(game.players.length, game.settings, game.log);
}

function cricketState(game: SavedCricket): GameState {
  return computeState(game.players.length, game.log, game.numbers.targets, game.variant, game.closes);
}

function killerState(game: SavedKiller): KillerState {
  return computeKiller(game.numbers, game.settings, game.log);
}

/**
 * Partie de 301 / 501 en cours : joueurs à gauche, cible et finishes à droite.
 * `volleyOver` : volée finie mais encore affichée ; aucun finish n'est proposé,
 * même après un bust qui laisse des fléchettes non lancées. `noel` : couronne
 * autour de la cible, dans son dessin ; la même à chaque appel.
 */
function x01Body(game: SavedX01, state: X01State, noel: boolean, volleyOver = false): HTMLElement {
  const list = element('div', `tv-players count-${game.players.length}`);
  game.players.forEach((name, player) => {
    const row = playerRow(player, player === state.current ? 'current' : '');
    row.append(
      element('div', 'tv-who', element('div', 'tv-name', name), element('div', 'tv-info', ...x01Info(state, player))),
      scoreElement(state.players[player].remaining),
    );
    list.append(row);
  });

  const me = state.players[state.current];
  const routes = me.opened && !volleyOver
    ? suggestFinishes(me.remaining, DARTS_PER_VOLLEY - state.darts.length, game.settings.doubleOut)
    : [];
  const side = element('div', 'tv-side');
  const target = targetSvg({ thrown: state.darts, aim: routes[0] ?? [], color: PLAYER_COLORS[state.current] });
  if (noel) target.prepend(wreath());
  side.append(target);
  if (routes.length > 0) {
    const [best, ...others] = routes.map((route) => element('span', 'tv-finish', finishLabel(route)));
    // Les autres choix passent ensemble à la ligne quand ils ne tiennent pas à côté du premier.
    side.append(element('div', 'tv-finishes', best, element('span', 'tv-other-finishes', ...others)));
  }
  return element('div', 'tv-x01', list, side);
}

/** Marques d'une case de Cricket, dessinées pour être nettes à toute taille. */
function markSvg(marks: number, close: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 40 40');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of markPaths(MARK_SHAPE, marks, close)) {
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', d);
    // Longueur ramenée à 1, pour que l'animation du tracé n'ait rien à mesurer.
    path.setAttribute('pathLength', '1');
    svg.append(path);
  }
  return svg;
}

/**
 * Partie de Cricket en cours, en grille : une ligne par joueur, une colonne par
 * numéro de la partie, assombrie une fois fermée par tous. Aucun joueur n'est mis en
 * avant : l'application ne suit pas les tours.
 */
function cricketBody(game: SavedCricket, state: GameState): HTMLElement {
  const { targets } = game.numbers;
  /** Case de la colonne `target`, assombrie si le numéro est fermé par tous. */
  const column = (className: string, target: number, content: Node | string): HTMLElement => {
    const el = element('div', className, content);
    el.dataset.target = String(target);
    el.classList.toggle('dead', isDeadTarget(state, target));
    return el;
  };
  const head = element(
    'div',
    'tv-numbers',
    element('div', ''),
    ...targets.map((t) => column('tv-number', t, t === BULL ? fr.bull : String(t))),
    element('div', 'tv-points', fr.tvPoints),
  );
  const rows = game.players.map((name, player) => {
    const { marks, score } = state.players[player];
    const close = state.closes[player];
    const row = playerRow(player);
    row.append(
      element(
        'div',
        close === USUAL_CLOSE ? 'tv-cell' : 'tv-cell with-info',
        element('div', 'tv-name', name),
        ...(close === USUAL_CLOSE ? [] : [element('div', 'tv-info', fr.touches(close))]),
      ),
      ...targets.map((t) => {
        const cell = column('tv-marks', t, markSvg(marks[t], close));
        cell.dataset.marks = String(Math.min(marks[t], close));
        return cell;
      }),
      element('div', 'tv-cell', scoreElement(score)),
    );
    return row;
  });
  return element('div', `tv-cricket count-${game.players.length}`, head, ...rows);
}

/** Fin de partie : gagnant, titre des cartes, dans leur ordre le joueur et le texte (score ou place) de chacune, et temps forts. */
interface FinalResult {
  winner: number;
  title: string;
  cards: { player: number; text: string }[];
  highlights: Highlight[];
}

/**
 * Résultat à montrer à l'écran final, ou `null` si la partie n'est pas finie :
 * scores dans l'ordre de jeu, ou classement du premier au dernier au Killer.
 */
function finalResult(game: SavedGame): FinalResult | null {
  if (game.game === 'killer') {
    const state = killerState(game);
    if (state.winner === null) return null;
    const cards = ranking(state).map((player, i) => ({ player, text: fr.rank(i + 1) }));
    return { winner: state.winner, title: fr.ranking, cards, highlights: killerHighlights(game) };
  }
  if (game.game === 'x01') {
    const { winner, players } = x01State(game);
    if (winner === null) return null;
    const cards = players.map((p, player) => ({ player, text: String(p.remaining) }));
    return { winner, title: fr.finalScoresX01, cards, highlights: x01Highlights(game) };
  }
  if (game.game === 'clock') {
    const state = clockState(game);
    const { winner, players } = state;
    if (winner === null) return null;
    const cards = players.map(({ target }, player) => ({ player, text: player === winner ? '✓' : fr.clockTarget(target) }));
    return { winner, title: fr.clockReached, cards, highlights: clockHighlights(game.players, state) };
  }
  const { winner, players } = cricketState(game);
  if (winner === null) return null;
  const cards = players.map((p, player) => ({ player, text: String(p.score) }));
  return { winner, title: fr.finalScores, cards, highlights: [] };
}

/** Même partie, avec les `count` premières saisies seulement. */
function withLog<T extends SavedGame>(game: T, count: number): T {
  return { ...game, log: game.log.slice(0, count) };
}

function sameGame(a: SavedGame | null, b: SavedGame | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Vrai si `longer` est la partie `game`, à laquelle s'ajoutent 0 saisie ou plus. */
function continues(longer: SavedGame, game: SavedGame): boolean {
  return sameGame(withLog(longer, game.log.length), game);
}

/** Vrai si `next` est la partie `game`, à laquelle s'ajoute une fin de volée. */
function isNextTurn(next: SavedKiller, game: SavedGame): boolean {
  return next.log.length === game.log.length + 1 && next.log.at(-1)!.kind === 'end' && continues(next, game);
}

/**
 * Volée de 301 / 501 terminée par la dernière saisie du journal, ou `null` :
 * le nombre de volées du joueur augmente entre le journal sans cette saisie
 * et le journal complet.
 */
function finishedVolley(game: SavedX01, state: X01State): { player: number; points: number; bust: boolean } | null {
  const before = x01State(withLog(game, game.log.length - 1));
  const player = before.current;
  const { volleys, lastVolley } = state.players[player];
  return lastVolley && volleys > before.players[player].volleys ? { player, ...lastVolley } : null;
}

/**
 * Rend `current` identique à `next` en ne touchant que ce qui diffère : pendant
 * un effet, le reste de l'écran n'est ni recalculé ni redessiné. `next` est
 * consommé.
 */
function morph(current: Element, next: Element): void {
  if (current.isEqualNode(next)) return;
  const hasText = (el: Element): boolean => [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE);
  if (current.nodeName !== next.nodeName || hasText(current) || hasText(next)) {
    current.replaceWith(next);
    return;
  }
  for (const name of current.getAttributeNames()) if (!next.hasAttribute(name)) current.removeAttribute(name);
  for (const name of next.getAttributeNames()) {
    const value = next.getAttribute(name)!;
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
  const [from, to] = [[...current.children], [...next.children]];
  from.forEach((child, i) => (to[i] ? morph(child, to[i]) : child.remove()));
  current.append(...to.slice(from.length));
}

/** Réduit la police des noms et des scores qui dépassent, à partir de leur taille prévue par le CSS. */
function fitAll(container: HTMLElement): void {
  for (const el of container.querySelectorAll<HTMLElement>('.tv-fit, .tv-name, .tv-score')) {
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size > MIN_FONT_PX) fitText(el, size, MIN_FONT_PX);
  }
}

/**
 * Crée l'écran de la télé dans `root`, sur l'attente d'un téléphone. Il est
 * dessiné pour 960 × 540 px puis mis à l'échelle de la fenêtre.
 *
 * L'affichage dépend de la liaison et du dernier état reçu :
 * - `waiting`, ou `lost` sans partie affichée : code à saisir. `waiting` oublie
 *   l'état reçu, pour ne pas montrer une ancienne partie au téléphone suivant ;
 * - `offline` sans partie affichée, `outdated` : message en plein écran ;
 * - partie affichée puis liaison perdue ou service injoignable : les scores
 *   restent, avec un bandeau.
 *
 * L'effet d'une saisie, un message de fin de volée (2 secondes) ou une
 * animation de victoire ne viennent que d'un état `live` ; tout nouvel état les
 * arrête, un changement de liaison ne les rejoue jamais. Effet et animation
 * continuent si la liaison est coupée puis rétablie sur la même partie.
 * L'animation couvre l'écran final, déjà en place.
 *
 * Après une fléchette, le message ou la victoire attend la fin de l'effet ; le
 * joueur qui vient de lancer reste alors à l'écran. Une marque gagnante de
 * Cricket se trace aussi avant la victoire. L'écran final d'un effet est
 * toujours celui que donne l'état reçu sans animation.
 *
 * Au Killer, les animations d'une saisie (src/tv/killer-show.ts) se jouent sur
 * l'état d'avant, puis l'élimination et le duel sur l'état reçu. « Joueur
 * suivant » ne les coupe pas : la carte active change aussitôt, le reste à la
 * fin. Leur fichier est demandé dès qu'un téléphone est relié ; tant qu'il
 * manque, l'état s'affiche directement. S'il n'existe plus sur le serveur
 * (nouvelle version mise en ligne), la page se recharge une fois (`reload`),
 * mais jamais tant qu'une partie ou un tirage est affiché.
 *
 * Au Tour de l'horloge, la fléchette gagnante est suivie de « Midi pile », qui
 * tient lieu d'animation de victoire.
 *
 * Une partie en préparation s'affiche à la place du message d'attente, tant que
 * le téléphone est relié.
 *
 * Un tirage au sort (ordre de jeu, numéros du Killer) remplace la partie
 * affichée, qui est oubliée ; seul un nouvel état ou un autre tirage y met fin.
 * Une liaison coupée n'y ajoute que le bandeau.
 *
 * Thème de Noël : choix du téléphone tant qu'il est relié ou que sa partie est
 * affichée, sinon date de la télé. Son décor reste en place derrière tous les
 * écrans ; pendant le tirage, l'animation de victoire et celles du Killer qui
 * occupent tout l'écran, la neige disparaît et les ampoules s'arrêtent, mais pas
 * pendant les effets de fléchette et de marque ni le message de volée, qui
 * reviennent sans cesse.
 */
export function createTvScreen(root: HTMLElement, reload: () => void = () => location.reload()): TvScreen {
  let link: LinkState = 'waiting';
  let code = '';
  let game: SavedGame | null = null;
  /** Partie en cours dont l'écran, tel quel, est en place ; `null` si autre chose est affiché. */
  let shown: SavedGame | null = null;
  /** Partie de Killer dont les cartes sont en place, quel que soit l'état qu'elles montrent. */
  let dealt: SavedKiller | null = null;
  /** Animations du Killer ; `null` tant qu'elles ne sont pas chargées. */
  let scenes: Scenes | null = null;
  /** Une animation du Killer, ou « Midi pile », occupe tout l'écran. */
  let fullscreen = false;
  /** Partie d'avant les derniers « Corriger » : la suivre à nouveau est un « Rétablir ». */
  let corrected: SavedGame | null = null;
  let closeMessage = (): void => {};
  let playing = false;
  let stopEffect = (): void => {};
  let celebrating = false;
  let stopCelebration = (): void => {};
  let drawing = false;
  /** Partie en préparation sur le téléphone, et son affiche si elle est en place. */
  let setup: SetupMessage | null = null;
  let poster: Poster | null = null;
  let stopDraw = (): void => {};
  /** Thème de Noël voulu par le téléphone ; `undefined` s'il ne le dit pas (version antérieure au thème). */
  let noel: boolean | undefined;
  /** Décor de Noël, gardé d'un affichage à l'autre ; `null` sans le thème. */
  let decor: HTMLElement | null = null;

  const view = element('div', 'tv');
  /** Bandeau de liaison, gardé d'un affichage à l'autre. */
  const banner = element('div', 'tv-banner');
  root.append(view);

  const resize = (): void => {
    const scale = Math.min(window.innerWidth / DESIGN_WIDTH, window.innerHeight / DESIGN_HEIGHT);
    view.style.setProperty('--scale', String(scale));
  };
  window.addEventListener('resize', resize);
  resize();

  /** Vrai si la partie ou le tirage reçu est à l'écran (à jour ou non). */
  const showsGame = (): boolean => (game !== null || drawing) && link !== 'waiting' && link !== 'outdated';

  /** Remplace ce qui est affiché, sauf le décor : le retirer relancerait la neige du début. */
  const place = (...content: Element[]): void => {
    dealt = null;
    poster = null;
    for (const el of [...view.children]) if (el !== decor) el.remove();
    view.append(...content);
  };

  /** Retire ou remet la neige, arrête ou relance les ampoules, à appeler après tout début ou fin d'animation en plein écran. */
  const updateSnow = (): void => {
    decor?.classList.toggle('still', celebrating || drawing || fullscreen);
  };

  /** Pose ou retire le thème de Noël ; vrai s'il change. */
  const updateNoel = (): boolean => {
    const on = (link === 'connected' || showsGame() ? noel : undefined) ?? isNoelSeason();
    if (on === (decor !== null)) return false;
    applyNoel(on);
    decor?.remove();
    decor = on ? noelDecor() : null;
    if (decor) view.prepend(decor);
    return true;
  };

  const updateBanner = (): void => {
    banner.textContent = link === 'offline' ? fr.tvOffline : fr.tvPhoneLost;
    banner.hidden = link === 'connected';
  };

  /** Écran sans partie : logo et contenu centré. */
  const notice = (...content: HTMLElement[]): HTMLElement =>
    element('div', 'tv-stage tv-notice', logo(), ...content);

  const noticeFor = (): HTMLElement => {
    if (link === 'outdated') return notice(element('p', 'tv-notice-text', fr.tvOutdated));
    if (link === 'connected') return notice(element('p', 'tv-notice-text', fr.tvStartGame));
    if (link === 'offline') {
      return notice(element('p', 'tv-notice-text', fr.tvOffline), element('p', 'tv-hint', fr.tvRetrying));
    }
    const address = location.host + import.meta.env.BASE_URL.replace(/\/$/, '');
    return notice(
      element('p', 'tv-code', code),
      element('div', 'tv-hint', element('p', '', fr.tvOpenApp(address)), element('p', '', fr.tvEnterCode)),
    );
  };

  const header = (saved: SavedGame): HTMLElement => {
    const { title, tags } = gameTitle(saved);
    return element(
      'header',
      'tv-header',
      element('div', 'tv-game', title),
      ...tags.map((tag) => element('div', 'tv-tag', tag)),
      banner,
      logo(),
    );
  };

  /** Écran final de victoire : nom du gagnant et bande à gauche à sa couleur, sur fond sombre. */
  const victory = (saved: SavedGame, { winner, title, cards: finals, highlights }: FinalResult): HTMLElement => {
    const cards = finals.map(({ player, text }) => {
      const card = element(
        'div',
        'tv-final',
        element('div', 'tv-final-name tv-fit', saved.players[player]),
        element('div', 'tv-final-score', text),
      );
      card.style.setProperty('--color', PLAYER_COLORS[player]);
      return card;
    });
    const stage = element(
      'div',
      'tv-stage',
      header(saved),
      element('div', 'tv-victory-title', fr.victory),
      element('div', 'tv-winner tv-fit', saved.players[winner]),
      element('div', 'tv-final-title', title),
      element('div', `tv-finals count-${saved.players.length}`, ...cards),
    );
    if (highlights.length > 0) {
      const facts = highlights.map(({ label, who, value }) =>
        element(
          'div',
          '',
          element('div', 'tv-highlight-label', label),
          element('div', 'tv-highlight-text tv-fit', who ? `${who} · ${value}` : value),
        ),
      );
      // Le nom du gagnant leur laisse la place (tv.css).
      stage.classList.add('with-highlights');
      stage.append(element('div', 'tv-highlights', ...facts));
    }
    const el = element('div', 'tv-victory', stage);
    el.style.setProperty('--color', PLAYER_COLORS[winner]);
    return el;
  };

  /**
   * Affiche la volée que la dernière saisie vient de terminer, s'il y en a une :
   * mêmes durée, félicitations et effets que sur le téléphone.
   */
  const showMessage = (saved: SavedX01, state: X01State): void => {
    const volley = finishedVolley(saved, state);
    if (!volley) return;
    const { player, points, bust } = volley;
    const max = !bust && points === MAX_VOLLEY;
    const text = bust ? fr.bust : max ? fr.maxVolley : String(points);
    const finished = { points, bust, opened: state.players[player].opened, remaining: state.players[player].remaining };
    const praiseText = praiseFor(finished);
    const praise = praiseText ? element('div', 'tv-message-praise', praiseText) : null;
    const score = element('div', bust || max ? 'tv-message-points long' : 'tv-message-points', text);
    const remaining = element('div', 'tv-message-remaining', fr.remainingAfter(finished.remaining));
    const overlay = element(
      'div',
      'tv-message',
      element(
        'div',
        'tv-stage',
        element('div', 'tv-message-name tv-fit', saved.players[player]),
        ...(praise ? [praise] : []),
        score,
        remaining,
      ),
    );
    overlay.style.setProperty('--color', PLAYER_COLORS[player]);
    view.append(overlay);
    fitAll(overlay);
    const stopVolley = showVolley({ overlay, score, remaining, praise }, finished, PLAYER_COLORS[player], {
      scale: window.innerHeight / DESIGN_HEIGHT,
      pivot: '25%',
      drop: 60,
    });
    const timer = setTimeout(() => closeMessage(), volleyMessageMs(finished));
    closeMessage = () => {
      clearTimeout(timer);
      stopVolley();
      overlay.remove();
    };
  };

  /** Écran final et, si la victoire vient d'être obtenue, animation par-dessus. */
  const showVictory = (saved: SavedGame, result: FinalResult, live: boolean): void => {
    const el = victory(saved, result);
    // À la même place que dans l'en-tête, mais devant l'animation.
    const top = element('div', 'tv-stage', element('div', 'tv-header tv-victory-banner', banner));
    place(el, top);
    fitAll(el);
    // Le Tour de l'horloge a déjà joué sa fin, « Midi pile ».
    if (!live || (saved.game === 'clock' && canAnimate())) return;
    celebrating = true;
    stopCelebration = celebrate(el, {
      kind: pickCelebration(Math.random, decor !== null),
      name: saved.players[result.winner],
      color: PLAYER_COLORS[result.winner],
      onEnd: () => {
        celebrating = false;
        updateSnow();
      },
    });
  };

  /** Arrête effet, message, animation de victoire et tirage en cours. */
  const stopAll = (): void => {
    stopEffect();
    if (playing) shown = null;
    playing = false;
    closeMessage();
    stopCelebration();
    celebrating = false;
    stopDraw();
    drawing = false;
  };

  /**
   * Met en place l'écran d'une partie en cours et renvoie ce qui est sous
   * l'en-tête. Cartes de la même partie de Killer déjà en place : elles sont
   * seulement mises à jour, l'écran ne saute pas.
   */
  const showBody = (saved: SavedGame, body: HTMLElement): HTMLElement => {
    updateBanner();
    if (dealt && sameGame(withLog(dealt, 0), withLog(saved, 0))) {
      const cards = view.querySelector<HTMLElement>('.tv-killer')!;
      prepare(body, () => {});
      morph(cards, body);
      return cards;
    }
    const stage = element('div', 'tv-stage', header(saved), body);
    if (decor && saved.game === 'cricket') stage.append(snowcap());
    place(stage);
    if (saved.game === 'killer') dealt = saved;
    fitAll(stage);
    return body;
  };

  const bodyOf = (saved: SavedGame): HTMLElement => {
    if (saved.game === 'killer') return killerBody(saved.players, killerState(saved), saved.settings);
    if (saved.game === 'clock') return clockBody(saved, clockState(saved));
    return saved.game === 'x01'
      ? x01Body(saved, x01State(saved), decor !== null)
      : cricketBody(saved, cricketState(saved));
  };

  /** Écran de la partie avant la saisie à animer ; déjà en place, il n'est pas redessiné. */
  const showBefore = (saved: SavedGame): HTMLElement =>
    sameGame(shown, saved)
      ? view.querySelector<HTMLElement>('.tv-x01, .tv-cricket, .tv-killer')!
      : showBody(saved, bodyOf(saved));

  /**
   * Met `next` en page à part, invisible, comme il le sera à la place de ce qui
   * est affiché : ajuste ses polices et y fait un calcul, sans toucher à l'écran.
   */
  const prepare = <T>(next: HTMLElement, measure: (stage: HTMLElement) => T): T => {
    // En-tête vide : seule sa hauteur compte.
    const stage = element('div', 'tv-stage tv-hidden', element('header', 'tv-header'), next);
    view.append(stage);
    fitAll(stage);
    const result = measure(stage);
    stage.remove();
    return result;
  };

  /**
   * Fléchette de 301 / 501 : elle vole au-dessus de l'état d'avant ; le nouvel
   * état, préparé d'avance, apparaît à l'impact. Si elle termine la volée ou la
   * partie, le joueur reste d'abord à l'écran avec ses trois fléchettes.
   */
  const playDart = (saved: SavedX01, dart: Dart, before: X01State): void => {
    const state = x01State(saved);
    const player = before.current;
    const volley = finishedVolley(saved, state);
    const last = volley !== null;
    const body = showBefore(withLog(saved, saved.log.length - 1));
    const shownState = last ? { ...state, current: player, darts: [...before.darts, dart] } : state;
    const next = x01Body(saved, shownState, decor !== null, last);
    const finishes = body.querySelector<HTMLElement>('.tv-finishes');
    if (last && finishes) {
      // La ligne des finishes garde sa place, vide : la cible ne bouge pas à l'impact.
      const space = element('div', 'tv-finishes-space');
      space.style.height = `${finishes.offsetHeight}px`;
      next.querySelector('.tv-side')!.append(space);
    }
    const at = prepare(next, (stage) => landingSpot(stage, next.querySelector('.tv-target')!, dart));
    stopEffect = throwDart(view, {
      dart,
      color: PLAYER_COLORS[player],
      at,
      last,
      // Ni sur un bust, ni sur la fléchette gagnante.
      ho: decor !== null && dart.segment === BULL && dart.multiplier === 2 && state.winner === null && !volley?.bust,
      from: before.players[player].remaining,
      to: state.players[player].remaining,
      onImpact() {
        morph(body, next);
        return body.querySelector<HTMLElement>('.current .tv-score')!;
      },
      onEnd: () => endEffect(saved, last),
    });
  };

  /**
   * Fléchette du Tour de l'horloge, comme au 301 / 501 : elle vole vers le numéro
   * visé. Le numéro touché clignote, puis le nouvel état apparaît ; tout de suite
   * pour un raté. Celle qui finit le tour laisse
   * d'abord le joueur à l'écran ; celle qui gagne est suivie de « Midi pile ».
   */
  const playClock = (saved: SavedClock, dart: Dart, before: ClockState): void => {
    const state = clockState(saved);
    const player = before.current;
    const won = state.winner !== null;
    const last = won || state.darts.length === 0;
    const body = showBefore(withLog(saved, saved.log.length - 1));
    const next = clockBody(saved, last && !won ? { ...state, current: player, darts: [...before.darts, dart] } : state);
    const at = prepare(next, (stage) => landingSpot(stage, next.querySelector('.tv-target')!, dart));
    const to = state.players[player].target;
    // Seuls des numéros défilent, pas « Bulle » ni « ✓ ».
    const counts = !won && to <= LAST_NUMBER;
    stopEffect = throwDart(view, {
      dart,
      color: PLAYER_COLORS[player],
      at,
      last,
      from: counts ? before.players[player].target : 0,
      to: counts ? to : 0,
      settle: dart.segment === 0 ? 0 : CLOCK_SETTLE_MS,
      onLand() {
        morph(body, clockBody(saved, { ...before, darts: [...before.darts, dart] }));
        blinkZone(body);
      },
      onImpact() {
        morph(body, next);
        return body.querySelector<HTMLElement>('.current .tv-score')!;
      },
      onEnd() {
        if (!won) {
          endEffect(saved, last);
          return;
        }
        fullscreen = true;
        updateSnow();
        const stop = playNoon(body, saved.players[player], PLAYER_COLORS[player], () => {
          fullscreen = false;
          endEffect(saved, true);
        });
        stopEffect = () => {
          fullscreen = false;
          stop();
        };
      },
    });
  };

  /** Marque de Cricket : le nouvel état est affiché aussitôt, l'effet se joue par-dessus. */
  const playMark = (saved: SavedCricket, mark: Mark, before: GameState): void => {
    const after = cricketState(saved);
    const body = showBefore(withLog(saved, saved.log.length - 1));
    const next = cricketBody(saved, after);
    prepare(next, () => {});
    morph(body, next);
    stopEffect = traceMark(view, {
      body,
      mark,
      color: PLAYER_COLORS[mark.player],
      before,
      after,
      onEnd: () => endEffect(saved, after.winner !== null),
    });
  };

  /** Animations `cues` du Killer sur les cartes de `body`, puis `then`. */
  const runShow = (loaded: Scenes, body: HTMLElement, cues: Cue[], then: () => void): void => {
    stopEffect = playShow(view, body, cues, loaded, {
      onFullscreen(on) {
        fullscreen = on;
        updateSnow();
      },
      onEnd: then,
    });
  };

  /**
   * Fléchette du Killer : l'attaque se joue sur l'état d'avant, l'élimination et
   * le duel sur l'état reçu. Celui-ci est relu à chaque fois : la main a pu
   * passer entre-temps ({@link passTurn}).
   */
  const playKiller = (saved: SavedKiller, before: KillerState, loaded: Scenes): void => {
    const { event, players, winner } = killerState(saved);
    if (!event) return;
    const target = event.kind === 'hit' ? event.target : event.player;
    const alive = players.flatMap(({ lives }, player) => (lives > 0 ? [player] : []));
    const cues = cuesFor(event, before.players[target].lives, alive);
    const latest = (): SavedKiller => game as SavedKiller;
    const update = (): HTMLElement => showBody(latest(), bodyOf(latest()));
    const finish = (): void => {
      if (winner === null) update();
      endEffect(latest(), winner !== null);
    };
    const [hit, ...rest] = cues;
    runShow(loaded, showBefore(withLog(saved, saved.log.length - 1)), [hit], () => {
      if (rest.length > 0) runShow(loaded, update(), rest, finish);
      else finish();
    });
  };

  /** « Joueur suivant » pendant une animation du Killer : seule la carte active change. */
  const passTurn = (saved: SavedKiller): void => {
    const { current } = killerState(saved);
    view.querySelectorAll('.tv-stage > .tv-killer > .tv-card').forEach((card, player) => {
      card.classList.toggle('current', player === current);
    });
  };

  /** Fin naturelle d'un effet ; `then` : l'écran suivant (message, victoire) prend la place. */
  const endEffect = (saved: SavedGame, then: boolean): void => {
    playing = false;
    shown = saved;
    if (then) render(true);
  };

  /**
   * Anime la dernière saisie de `saved`, déduite de son journal ; faux s'il n'y
   * a rien à animer : saisie par volée, fin de volée, fléchette sans effet,
   * animations indisponibles ou, au Killer, pas encore chargées.
   */
  const play = (saved: SavedGame): boolean => {
    if (!canAnimate() || !showsGame() || saved.log.length === 0) return false;
    if (saved.game === 'killer') {
      const entry = saved.log.at(-1)!;
      const before = killerState(withLog(saved, saved.log.length - 1));
      if (entry.kind !== 'dart' || !isKillerHit(before, saved.settings, entry)) return false;
      if (!scenes) {
        // Chargement raté ou en cours : cette touche s'affiche directement, une suivante sera animée.
        requestScenes();
        return false;
      }
      stopAll();
      playKiller(saved, before, scenes);
    } else if (saved.game === 'clock') {
      const dart = saved.log.at(-1)!;
      const before = clockState(withLog(saved, saved.log.length - 1));
      if (!isClockDart(before, dart)) return false;
      stopAll();
      playClock(saved, dart, before);
    } else if (saved.game === 'x01') {
      const entry = saved.log.at(-1)!;
      const before = x01State(withLog(saved, saved.log.length - 1));
      if (entry.kind !== 'dart' || !isValidDart(entry) || before.winner !== null) return false;
      stopAll();
      playDart(saved, entry, before);
    } else {
      const mark = saved.log.at(-1)!;
      const before = cricketState(withLog(saved, saved.log.length - 1));
      if (before.winner !== null || !before.players[mark.player] || !before.targets.includes(mark.target)) return false;
      stopAll();
      playMark(saved, mark, before);
    }
    playing = true;
    updateSnow();
    return true;
  };

  /** Redessine tout l'écran ; `live` : l'état vient d'une saisie qui vient d'être faite. */
  const render = (live: boolean): void => {
    stopAll();
    shown = null;
    updateNoel();
    const result = game && finalResult(game);
    if (setup && link === 'connected') {
      const next = createPoster(logo(), decor !== null);
      place(next.el);
      next.update(setup);
      poster = next;
    } else if (!game || !showsGame()) {
      place(noticeFor());
      // Écran libre : le fichier est redemandé, pour ne recharger la page que si le serveur répond.
      if (scenesMissing()) requestScenes();
    } else if (result) {
      updateBanner();
      showVictory(game, result, live);
    } else {
      showBody(game, bodyOf(game));
      shown = game;
      if (live && game.game === 'x01') showMessage(game, x01State(game));
    }
    updateSnow();
  };

  /**
   * Suit les « Corriger » entre `game` et la partie reçue `next`, un par état,
   * et reconnaît un « Rétablir » : le téléphone l'envoie comme une saisie, mais
   * il redonne une partie déjà vue avant correction.
   */
  const isRedo = (next: SavedGame | null, live: boolean): boolean => {
    if (live) {
      if (corrected && !(next && continues(corrected, next))) corrected = null;
      return corrected !== null;
    }
    const undone = game && next && game.log.length - next.log.length <= 1 && continues(game, next);
    corrected = undone ? (corrected ?? game) : null;
    return false;
  };

  /**
   * Demande les animations du Killer, sans les attendre ; après un échec, l'appel
   * suivant interroge de nouveau le réseau. Fichier disparu du serveur et écran
   * libre : la page se recharge, une seule fois tant qu'elles n'ont pas été
   * obtenues.
   */
  const requestScenes = (): void => {
    if (scenes || !canAnimate()) return;
    void loadScenes().then((loaded) => {
      scenes = loaded;
      if (loaded) disarmReload(SCENES_RELOADED_KEY);
      else if (scenesMissing() && !showsGame() && armReload(SCENES_RELOADED_KEY)) reload();
    });
  };

  render(false);
  return {
    setCode(next) {
      code = next;
      if (!showsGame()) render(false);
    },
    setLink(next) {
      if (next === link) return;
      const wasShown = showsGame();
      link = next;
      if (link === 'waiting') game = setup = null;
      if (link === 'connected') requestScenes();
      // Partie toujours à l'écran : seul le bandeau change, le message ou l'animation en cours reste.
      if (wasShown && showsGame()) updateBanner();
      else render(false);
    },
    show(message) {
      noel = message.noel;
      setup = null;
      if (updateNoel()) {
        // Thème changé : l'écran en place n'est plus le bon, rien ne continue.
        stopAll();
        shown = null;
      }
      const next = message.game;
      // Reconnexion : le téléphone renvoie la même partie, l'effet ou l'animation continue.
      if ((playing || celebrating) && sameGame(next, game)) return;
      // Killer, « Joueur suivant », même reçu seulement à la reconnexion : l'animation va au bout.
      if (playing && game && next?.game === 'killer' && isNextTurn(next, game)) {
        game = next;
        passTurn(next);
        return;
      }
      const redo = isRedo(next, message.live);
      game = next;
      // Au Tour de l'horloge, « Midi pile » suit la fléchette : une victoire rétablie, ou refaite à l'identique, la rejoue.
      const noon = game?.game === 'clock' && clockState(game).winner !== null;
      if (message.live && (!redo || noon) && game && play(game)) return;
      render(message.live);
    },
    draw(message) {
      stopAll();
      game = shown = corrected = setup = null;
      drawing = true;
      updateBanner();
      // Cadre du seul bandeau : le tirage se pose par-dessus, sans fond, pour le laisser voir.
      place(element('div', 'tv-stage', element('div', 'tv-header', banner)));
      stopDraw = showDraw(view, message, PLAYER_COLORS);
      updateSnow();
    },
    numbers({ players, numbers, settings }) {
      stopAll();
      game = shown = corrected = setup = null;
      drawing = true;
      // Les cartes de la partie qui va commencer, sans joueur actif : la partie prend ensuite leur place.
      const start: SavedKiller = { v: SCHEMA_VERSION, game: 'killer', players, numbers, settings, log: [] };
      const body = showBody(start, killerBody(players, { ...killerState(start), current: -1 }, settings));
      if (scenes && canAnimate()) {
        runShow(scenes, body, [{ moment: 'draw', player: 0, target: 0, lost: 0, lives: settings.lives }], () => {});
      }
      requestScenes();
      updateSnow();
    },
    setup(message) {
      setup = message;
      game = corrected = null;
      if (poster) poster.update(message);
      else render(false);
    },
  };
}
