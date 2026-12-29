import { fr } from '../i18n/fr';
import { computeKiller, isKillerHit } from '../killer/engine';
import type { KillerEntry, KillerSettings, KillerState } from '../killer/types';
import { isNoelOn } from '../noel';
import { keepScreenOn, vibrate } from '../platform';
import { loadGame, saveKillerGame } from '../storage';
import { publishGame } from '../tv/publish';
import { onBack } from './back';
import { pressOnClick } from './effects';
import { fitText } from './fit';
import { confirmQuit, flash } from './game';
import { icon } from './icons';
import { becomeKiller, loseLives, passTurn } from './killer-effects';
import { snowEdge } from './noel-decor';
import { PLAYER_COLORS } from './player-colors';
import { navigate } from './router';

/** Vibration plus longue qu'une saisie ordinaire pour signaler une élimination (ms). */
const OUT_VIBRATION_MS = 200;
/**
 * Durée pendant laquelle des touches qui viennent d'apparaître sont ignorées
 * (ms) : le second appui d'un double toucher tomberait sur l'une d'elles.
 */
const NEW_KEYS_DELAY_MS = 300;
/** Cœur d'une vie, dans une grille de 24 × 24. */
const HEART_PATH =
  'M12 21.2l-1.5-1.3C5.2 15.1 2 12.2 2 8.6 2 5.7 4.3 3.4 7.2 3.4c1.9 0 3.6 1 4.8 2.6 1.2-1.6 2.9-2.6 4.8-2.6 2.9 0 5.2 2.3 5.2 5.2 0 3.6-3.2 6.5-8.5 11.3z';

/** Ce que l'écran de partie du Killer fournit à l'écran de victoire. */
export interface KillerVictoryContext {
  /** Écran de partie, sur lequel la victoire s'affiche en surimpression. */
  screen: HTMLElement;
  /** Noms des joueurs, dans l'ordre de jeu. */
  players: string[];
  /** Journal de la partie, pour ses temps forts. */
  log: readonly KillerEntry[];
  /** Réglages de la partie, pour que « Rejouer » refasse la même partie. */
  settings: KillerSettings;
  /**
   * Retire la dernière saisie (sauvegarde et tableau mis à jour, vibration et
   * clignotement de la ligne concernée) et la rend disponible pour « Rétablir ».
   */
  undo: () => void;
}

/** `live` : la victoire vient d'être obtenue (et non rouverte depuis une partie reprise). */
type KillerVictoryCallback = (state: KillerState, context: KillerVictoryContext, live: boolean) => void;

let victoryCallback: KillerVictoryCallback | null = null;

/**
 * Enregistre la fonction appelée quand la partie de Killer affichée a un
 * gagnant : après la saisie qui donne la victoire, et dès l'affichage de
 * l'écran si la partie reprise est déjà gagnée (`live` vaut alors `false`).
 * `null` retire la fonction enregistrée.
 */
export function onKillerVictory(cb: KillerVictoryCallback | null): void {
  victoryCallback = cb;
}

/**
 * Ligne touchée par la dernière entrée du journal : celle de la victime pour
 * une attaque, celle du joueur qui devient Killer ou se touche lui-même.
 * `null` pour une fin de volée.
 */
function touchedRow({ event }: KillerState): number | null {
  if (!event) return null;
  return event.kind === 'hit' ? event.target : event.player;
}

/**
 * Écran de partie du Killer, affiché par le routeur quand la partie
 * sauvegardée est une partie de Killer.
 *
 * Affichage : le joueur actif (sans le rang de sa fléchette, inconnu : les
 * fléchettes ratées ne se saisissent pas), puis une ligne par joueur, dans l'ordre de jeu et à sa couleur : numéro, nom, vies en
 * cœurs (les vies perdues restent en creux) et touches. Le numéro d'un Killer
 * passe sur fond plein, avec le mot « Killer » dont la place est réservée
 * d'avance. Un éliminé est grisé, « K.O. » à la place de ses touches, sans que
 * sa ligne change de hauteur : les touches des autres ne bougent jamais.
 *
 * Saisie : chaque touche vaut une fléchette sur le numéro de la ligne, en
 * simple, double ou triple (« Double » seul en « Doubles seulement »). Tant que
 * le joueur actif n'est pas Killer, elles laissent place à une seule grande
 * touche sur sa ligne, « Devenir Killer » : le multiplicateur n'y change rien,
 * et il ne peut attaquer personne. Une fois Killer, les touches de sa propre
 * ligne, qui lui coûtent des vies, sont en simple contour. Des touches qui viennent d'apparaître sont
 * ignorées un court instant ({@link NEW_KEYS_DELAY_MS}). La main passe seule après la 3e ; « Joueur suivant » termine la volée avant
 * (fléchettes ratées ou hors des numéros en jeu). Un toucher que le moteur
 * refuserait n'écrit rien : la règle est revérifiée à chaque toucher, l'écran
 * pouvant avoir changé entre deux touchers rapides.
 *
 * L'état est toujours recalculé depuis le journal sauvegardé ; l'écran est
 * construit une seule fois puis mis à jour sur place. Chaque saisie est
 * sauvegardée aussitôt. « Corriger » retire la dernière saisie, y compris celle
 * d'un joueur précédent ou une élimination, et l'empile pour « Rétablir » ;
 * toute nouvelle saisie vide cette pile, qui n'est pas sauvegardée. Chaque
 * saisie, correction ou rétablissement fait vibrer l'appareil (plus longtemps
 * pour une élimination) et clignoter la ligne touchée ({@link touchedRow}) ; pour
 * une fin de volée, celle du joueur qui la termine. Une saisie joue en plus ses
 * réactions (src/ui/killer-effects.ts).
 *
 * Partie gagnée : touches et « Joueur suivant » désactivés, « Corriger » reste
 * actif. Sans partie de Killer sauvegardée valide, retour à l'accueil.
 *
 * Retour (Android) ouvre la fenêtre « Quitter », comme dans les autres jeux.
 */
export function render(root: HTMLElement): void {
  const saved = loadGame();
  if (saved.status !== 'ok' || saved.game.game !== 'killer') {
    navigate('home');
    return;
  }
  const { players, numbers, settings } = saved.game;
  const log: KillerEntry[] = [...saved.game.log];
  /** Saisies corrigées, la dernière corrigée en fin de tableau. */
  const redoStack: KillerEntry[] = [];
  const compute = (): KillerState => computeKiller(numbers, settings, log);
  /** Le joueur actif attaque-t-il (touches de tous) ou doit-il devenir Killer ? `null` avant l'affichage. */
  let attacking: boolean | null = null;
  /** Heure (`performance.now`) avant laquelle les touches des lignes sont ignorées. */
  let keysFrom = 0;
  const multipliers = settings.doublesOnly ? ([2] as const) : ([1, 2, 3] as const);

  const screen = document.createElement('section');
  screen.className = 'screen killer';

  const turn = document.createElement('p');
  turn.className = 'killer-turn';
  turn.setAttribute('role', 'status');

  const board = document.createElement('ol');
  board.className = 'killer-board';
  board.classList.toggle('doubles-only', settings.doublesOnly);
  board.style.setProperty('--count', String(players.length));
  const rows = players.map((name, player) => {
    const li = document.createElement('li');
    li.className = 'killer-row';
    li.dataset.player = String(player);
    li.style.setProperty('--color', PLAYER_COLORS[player]);
    const badge = document.createElement('span');
    badge.className = 'killer-badge';
    const number = document.createElement('span');
    number.className = 'killer-number';
    number.textContent = String(numbers[player]);
    const sign = document.createElement('span');
    sign.className = 'killer-sign';
    badge.append(number, ' ', sign);
    const info = document.createElement('span');
    info.className = 'killer-info';
    const label = document.createElement('span');
    label.className = 'killer-name';
    label.textContent = name;
    label.title = name;
    const lives = document.createElement('span');
    lives.className = 'killer-lives-left';
    lives.setAttribute('role', 'img');
    const hearts = Array.from({ length: settings.lives }, heart);
    lives.append(...hearts);
    info.append(label, lives);
    const keys = document.createElement('span');
    keys.className = 'killer-keys';
    const hits = multipliers.map((multiplier) => {
      const el = button([fr.single, fr.double, fr.triple][multiplier - 1], 'button killer-hit');
      el.dataset.multiplier = String(multiplier);
      el.setAttribute('aria-label', fr.killerHit(name, multiplier));
      el.addEventListener('click', () => throwAt(player, multiplier));
      return el;
    });
    const claimText = settings.doublesOnly ? fr.becomeKillerDouble : fr.becomeKiller;
    const claim = button(claimText, 'button killer-claim');
    claim.setAttribute('aria-label', `${name}, ${claimText}`);
    claim.addEventListener('click', () => throwAt(player, multipliers[0]));
    const ko = document.createElement('span');
    ko.className = 'killer-ko';
    ko.textContent = fr.knockedOut;
    li.append(badge, info, keys);
    board.append(li);
    return { li, badge, sign, label, info, lives, hearts, keys, hits, claim, ko };
  });

  /** Reporte l'état calculé sur l'écran, en ne touchant que ce qui change. */
  const update = (state: KillerState): void => {
    const over = state.winner !== null;
    const text = over ? fr.victory : fr.killerTurn(players[state.current]);
    if (turn.textContent !== text) {
      turn.textContent = text;
      turn.style.setProperty('--color', PLAYER_COLORS[state.current]);
      fitText(turn);
    }
    const attack = over || state.players[state.current].killer;
    if (attacking !== null && attack !== attacking) keysFrom = performance.now() + NEW_KEYS_DELAY_MS;
    attacking = attack;
    state.players.forEach((p, player) => {
      const row = rows[player];
      const out = p.lives === 0;
      row.li.classList.toggle('active', player === state.current);
      row.li.classList.toggle('is-killer', p.killer && !out);
      row.li.classList.toggle('out', out);
      setText(row.sign, p.killer && !out ? fr.killerSign : '');
      row.lives.setAttribute('aria-label', fr.livesLeft(p.lives));
      row.hearts.forEach((el, i) => el.classList.toggle('lost', i >= p.lives));
      for (const el of row.hits) el.disabled = over;
      setKeys(row.keys, attack ? row.hits : player === state.current ? [row.claim] : []);
      if (out && !row.ko.isConnected) {
        row.lives.remove();
        row.keys.replaceWith(row.ko);
      } else if (!out && row.ko.isConnected) {
        row.info.append(row.lives);
        row.ko.replaceWith(row.keys);
      }
    });
    next.disabled = over;
    undo.disabled = log.length === 0;
    redo.disabled = redoStack.length === 0;
  };

  /**
   * Ajoute une saisie au journal, la sauvegarde, la transmet et l'affiche, avec
   * clignotement et vibration ; prévient de la victoire si elle la donne.
   * Commun aux touches, à « Joueur suivant » et à « Rétablir ».
   */
  const addEntry = (entry: KillerEntry): void => {
    const player = compute().current;
    log.push(entry);
    saveKillerGame({ players, numbers, settings, log });
    publishGame(true);
    const state = compute();
    update(state);
    flash(rows[touchedRow(state) ?? player].li);
    if (state.event?.kind === 'hit' && state.event.out) vibrate(OUT_VIBRATION_MS);
    else vibrate();
    react(state, player);
    if (state.winner !== null) victoryCallback?.(state, context, true);
  };

  /**
   * Réactions à la saisie que vient de faire `player` : devenir Killer, vies
   * perdues, passage de la main. Pas pour une correction, comme sur la télé.
   */
  const react = ({ event, players: states, current, winner }: KillerState, player: number): void => {
    if (event?.kind === 'killer') {
      becomeKiller(rows[event.player], states[current].killer ? rows.map(({ hits }) => hits) : []);
    } else if (event) {
      loseLives(rows[event.target], event.lost, states[event.target].lives, event.out);
    }
    if (winner === null && current !== player) passTurn(turn, rows[current]);
  };

  /**
   * Fléchette sur le numéro de `player`. Sans effet si le moteur la refuse ou si
   * les touches viennent d'apparaître.
   */
  const throwAt = (player: number, multiplier: 1 | 2 | 3): void => {
    if (performance.now() < keysFrom) return;
    const dart: KillerEntry = { kind: 'dart', segment: numbers[player], multiplier };
    if (isKillerHit(compute(), settings, dart)) enter(dart);
  };

  /** Nouvelle saisie : rend caduques les saisies corrigées (pile de « Rétablir » vidée). */
  const enter = (entry: KillerEntry): void => {
    redoStack.length = 0;
    addEntry(entry);
  };

  /**
   * Retire la dernière saisie du journal et l'empile pour « Rétablir » ; la
   * ligne qu'elle avait touchée clignote, ou celle du joueur qui reprend la
   * main si c'était une fin de volée. Sans effet sur une partie vierge.
   */
  const undoLast = (): void => {
    if (log.length === 0) return;
    const touched = touchedRow(compute());
    redoStack.push(log.pop()!);
    saveKillerGame({ players, numbers, settings, log });
    publishGame(false);
    const state = compute();
    update(state);
    flash(rows[touched ?? state.current].li);
    vibrate();
  };

  /** Remet au journal la dernière saisie corrigée, comme une saisie ordinaire. Sans effet s'il n'y en a pas. */
  const redoLast = (): void => {
    const restored = redoStack.pop();
    if (restored) addEntry(restored);
  };

  const context: KillerVictoryContext = { screen, players, log, settings, undo: undoLast };

  const next = button(fr.nextPlayer, 'button killer-next');
  next.id = 'next-player';
  next.addEventListener('click', () => {
    if (compute().winner === null) enter({ kind: 'end' });
  });

  // Réaction de toute touche, avant que la saisie ne change l'écran.
  pressOnClick(screen);

  const actions = document.createElement('div');
  actions.className = 'game-actions';
  const undo = button(fr.correct, 'button undo');
  undo.id = 'undo';
  undo.prepend(icon('undo'));
  undo.addEventListener('click', undoLast);
  const redo = button(fr.redo, 'button redo');
  redo.id = 'redo';
  redo.prepend(icon('redo'));
  redo.addEventListener('click', redoLast);
  const quit = button(fr.quit, 'button quit');
  quit.id = 'quit';
  quit.addEventListener('click', confirmQuit);
  actions.append(undo, redo, quit);

  screen.append(turn, board, next, actions);
  if (isNoelOn()) screen.append(snowEdge());
  root.append(screen);
  // Avant la victoire éventuelle, dont l'action de Retour passe devant.
  onBack(confirmQuit);

  const state = compute();
  update(state);
  // Les largeurs ne sont connues qu'une fois le tableau dans le document.
  for (const row of rows) fitText(row.label);
  void keepScreenOn();
  if (state.winner !== null) victoryCallback?.(state, context, false);
}

/** Cœur dessiné, plein ou en creux (classe `lost`) : le même sur tous les appareils, contrairement à un emoji. */
function heart(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'killer-heart');
  svg.setAttribute('viewBox', '0 0 24 24');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', HEART_PATH);
  svg.append(path);
  return svg;
}

/** Met `buttons` dans `keys`, sans rien toucher s'ils y sont déjà. */
function setKeys(keys: HTMLElement, buttons: readonly HTMLButtonElement[]): void {
  if (keys.childElementCount !== buttons.length || keys.firstElementChild !== (buttons[0] ?? null)) {
    keys.replaceChildren(...buttons);
  }
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

function button(label: string, className: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = className;
  el.textContent = label;
  return el;
}
