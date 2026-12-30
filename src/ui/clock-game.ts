import './clock-game.css';
import { BULL_STEP, computeClock, isClockDart, lastStep, segmentOf } from '../clock/engine';
import type { ClockState } from '../clock/types';
import { fr } from '../i18n/fr';
import { isNoelOn } from '../noel';
import { keepScreenOn, vibrate } from '../platform';
import { loadGame, saveClockGame } from '../storage';
import { publishGame } from '../tv/publish';
import type { Dart } from '../x01/types';
import { onBack } from './back';
import { type ClockVictoryContext, showClockVictory } from './clock-victory';
import { BOUNCE, animate, pressOnClick, shake } from './effects';
import { fitText } from './fit';
import { confirmQuit, flash } from './game';
import { icon } from './icons';
import { snowEdge } from './noel-decor';
import { PLAYER_COLORS } from './player-colors';
import { navigate } from './router';
import { rulesButton } from './rules';

/** Durée pendant laquelle des touches qui viennent de changer de place sont ignorées (ms), comme au Killer. */
const NEW_KEYS_DELAY_MS = 300;

/**
 * Écran de partie du Tour de l'horloge, chargé à la demande par le routeur quand
 * la partie sauvegardée est de ce jeu.
 *
 * Affichage : le joueur actif, le numéro qu'il vise, en très grand et à sa
 * couleur, les fléchettes de son tour, puis une ligne par joueur avec son
 * avancement et son numéro.
 *
 * Saisie : « Raté » ou « Touché » ; avec « Doubles et triples avancent plus
 * vite », « Touché » laisse place à « Simple », « Double » et « Triple », sauf
 * sur la bulle, où ils ne changent rien. Le tour passe seul après 3 fléchettes.
 *
 * L'état est toujours recalculé depuis le journal sauvegardé. Sauvegarde, envoi
 * à la télé, « Corriger », « Rétablir », « Quitter », règles et Retour : comme
 * dans les autres jeux. Sans partie valide, retour à l'accueil.
 */
export function render(root: HTMLElement): void {
  const saved = loadGame();
  if (saved.status !== 'ok' || saved.game.game !== 'clock') {
    navigate('home');
    return;
  }
  const { players, settings } = saved.game;
  const log: Dart[] = [...saved.game.log];
  /** Saisies corrigées, la dernière corrigée en fin de tableau. */
  const redoStack: Dart[] = [];
  const compute = (): ClockState => computeClock(players.length, settings, log);
  const steps = lastStep(settings);
  /** Heure (`performance.now`) avant laquelle les touches sont ignorées. */
  let keysFrom = 0;

  const screen = document.createElement('section');
  screen.className = 'screen clock';
  // Réaction de toute touche, avant que la saisie ne change l'écran.
  pressOnClick(screen);

  const turn = text('p', 'clock-turn');
  turn.setAttribute('role', 'status');
  const aim = text('div', 'clock-aim');
  const below = text('div', 'clock-below');
  const darts = text('span', 'clock-darts');
  darts.setAttribute('role', 'img');
  const then = text('span', '');
  below.append(darts, then);

  const keys = text('div', 'clock-keys');
  const key = (label: string, className: string, multiplier: Dart['multiplier'] | 0): HTMLButtonElement => {
    const el = button(label, `button clock-key ${className}`);
    el.addEventListener('click', () => throwDart(multiplier));
    return el;
  };
  const miss = key(fr.clockMiss, 'clock-miss', 0);
  const single = key(fr.clockHit, 'clock-hit', 1);
  const multiples = [key(fr.single, 'clock-hit', 1), key(fr.double, 'clock-hit', 2), key(fr.triple, 'clock-hit', 3)];

  const board = document.createElement('ol');
  board.className = 'clock-board';
  board.style.setProperty('--count', String(players.length));
  board.style.setProperty('--steps', String(steps));
  const rows = players.map((name, player) => {
    const li = text('li', 'clock-row');
    li.style.setProperty('--color', PLAYER_COLORS[player]);
    const label = text('span', 'clock-name', name);
    label.title = name;
    const bar = text('span', 'clock-bar');
    const target = text('strong', 'clock-target');
    li.append(label, bar, target);
    board.append(li);
    return { li, label, bar, target };
  });

  /** Reporte l'état calculé sur l'écran. */
  const update = ({ players: states, current, darts: thrown, winner }: ClockState): void => {
    const over = winner !== null;
    const { target } = states[current];
    screen.style.setProperty('--color', PLAYER_COLORS[current]);
    turn.textContent = over ? fr.victory : fr.killerTurn(players[current]);
    fitText(turn);
    aim.textContent = over ? '✓' : fr.clockTarget(target);
    aim.classList.toggle('word', target >= BULL_STEP && !over);
    then.textContent = over ? '' : target === steps ? fr.clockToWin : fr.clockThen(target + 1);
    darts.setAttribute('aria-label', fr.clockThrown(thrown.length));
    darts.replaceChildren(
      ...[0, 1, 2].map((i) => text('i', !thrown[i] ? '' : thrown[i].segment === 0 ? 'missed' : 'touched')),
    );
    const hits = settings.fast && target < BULL_STEP ? multiples : [single];
    if (!hits[0].isConnected) {
      if (keys.childElementCount > 0) keysFrom = performance.now() + NEW_KEYS_DELAY_MS;
      keys.replaceChildren(miss, ...hits);
    }
    for (const el of [miss, single, ...multiples]) el.disabled = over;
    states.forEach((p, player) => {
      const row = rows[player];
      row.li.classList.toggle('active', player === current);
      row.bar.style.setProperty('--done', String(Math.min(p.target - 1, steps)));
      row.target.textContent = player === winner ? '✓' : fr.clockTarget(p.target);
    });
    undo.disabled = log.length === 0;
    redo.disabled = redoStack.length === 0;
  };

  /**
   * Ajoute une fléchette au journal, la sauvegarde, la transmet et l'affiche,
   * avec ses réactions ; montre la victoire si elle la donne. Commun aux touches
   * et à « Rétablir ».
   */
  const addDart = (dart: Dart): void => {
    const player = compute().current;
    log.push(dart);
    saveClockGame({ players, settings, log });
    publishGame(true);
    const state = compute();
    update(state);
    flash(rows[player].li);
    vibrate();
    if (dart.segment !== 0) animate(rows[player].target, [{ transform: 'scale(1.8)' }, { transform: 'none' }], 300);
    if (state.current !== player) {
      for (const el of [turn, aim]) animate(el, [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280);
    } else if (dart.segment === 0) {
      shake(aim, 9, 300);
    } else {
      animate(aim, [{ transform: 'scale(1.5)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], 300, { easing: BOUNCE });
    }
    if (state.winner !== null) showClockVictory(state, context, true);
  };

  /** Fléchette du joueur actif sur le numéro qu'il vise, ou ratée (0) ; vide la pile de « Rétablir ». */
  const throwDart = (multiplier: Dart['multiplier'] | 0): void => {
    if (performance.now() < keysFrom) return;
    const state = compute();
    const segment = multiplier === 0 ? 0 : segmentOf(state.players[state.current].target);
    const dart: Dart = { kind: 'dart', segment, multiplier: multiplier || 1 };
    if (!isClockDart(state, dart)) return;
    redoStack.length = 0;
    addDart(dart);
  };

  /** Retire la dernière fléchette, empilée pour « Rétablir » ; la ligne de celui qui l'avait lancée clignote. */
  const undoLast = (): void => {
    if (log.length === 0) return;
    redoStack.push(log.pop()!);
    saveClockGame({ players, settings, log });
    publishGame(false);
    const state = compute();
    update(state);
    flash(rows[state.current].li);
    vibrate();
  };

  const context: ClockVictoryContext = { screen, players, settings, undo: undoLast };

  const undo = button(fr.correct, 'button undo');
  undo.id = 'undo';
  undo.prepend(icon('undo'));
  undo.addEventListener('click', undoLast);
  const redo = button(fr.redo, 'button redo');
  redo.id = 'redo';
  redo.prepend(icon('redo'));
  redo.addEventListener('click', () => {
    const restored = redoStack.pop();
    if (restored) addDart(restored);
  });
  const quit = button(fr.quit, 'button quit');
  quit.id = 'quit';
  quit.addEventListener('click', confirmQuit);
  const actions = text('div', 'game-actions');
  actions.append(undo, redo, quit, rulesButton(() => ({ game: 'clock', settings })));

  screen.append(turn, aim, below, keys, board, actions);
  if (isNoelOn()) screen.append(snowEdge());
  root.append(screen);
  // Avant la victoire éventuelle, dont l'action de Retour passe devant.
  onBack(confirmQuit);

  const state = compute();
  update(state);
  // Les largeurs ne sont connues qu'une fois les lignes dans le document.
  for (const row of rows) fitText(row.label);
  void keepScreenOn();
  if (state.winner !== null) showClockVictory(state, context, false);
}

function text(tag: string, className: string, content = ''): HTMLElement {
  const el = document.createElement(tag);
  el.className = className;
  el.textContent = content;
  return el;
}

function button(label: string, className: string): HTMLButtonElement {
  const el = text('button', className, label) as HTMLButtonElement;
  el.type = 'button';
  return el;
}
