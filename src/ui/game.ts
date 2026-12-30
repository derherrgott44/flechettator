import { computeState, isDeadTarget, isMarkAllowed } from '../cricket/engine';
import { USUAL_CLOSE } from '../cricket/marks';
import type { GameNumbers } from '../cricket/numbers';
import { BULL, type GameState, type Mark, type Target, type Variant } from '../cricket/types';
import { fr } from '../i18n/fr';
import { isNoelOn } from '../noel';
import { keepScreenOn, releaseScreen, vibrate } from '../platform';
import { clearGame, loadGame, saveGame } from '../storage';
import { publishGame } from '../tv/publish';
import { onBack } from './back';
import { drawMark, markDrawing, scorePoints, turnOff } from './cricket-effects';
import { openDialog } from './dialog';
import { finishCounts, press, pressOnClick } from './effects';
import { fitText } from './fit';
import { icon } from './icons';
import { snowEdge } from './noel-decor';
import { PLAYER_COLORS } from './player-colors';
import { navigate } from './router';
import { rulesButton } from './rules';

/** Au-delà, une colonne est trop étroite pour « 5 touches » sous le nom. */
const ROOMY_PLAYERS = 4;
/** Délai minimal entre l'armement et la confirmation de l'abandon (ms). */
const ABANDON_CONFIRM_DELAY_MS = 300;

/**
 * Symbole d'une case selon le nombre de marques : `/`, `✕`, puis `⊗` une fois
 * fermée, en `close` touches ; à 2 touches, la première donne déjà `✕`.
 */
export function symbolFor(marks: number, close = USUAL_CLOSE): '' | '/' | '✕' | '⊗' {
  if (marks <= 0) return '';
  if (marks >= close) return '⊗';
  return marks === 1 && close > 2 ? '/' : '✕';
}

/**
 * Nom de chaque symbole, posé dans `data-symbol` sur la case. Le symbole écrit
 * est caché par le CSS, qui montre la marque dessinée (`markDrawing`).
 */
const SYMBOL_NAMES: Record<ReturnType<typeof symbolFor>, string> = {
  '': 'none',
  '/': 'slash',
  '✕': 'cross',
  '⊗': 'closed',
};

/** Ce que l'écran de partie fournit à l'écran de victoire. */
export interface VictoryContext {
  /** Écran de partie, sur lequel la victoire s'affiche en surimpression. */
  screen: HTMLElement;
  /** Noms des joueurs, dans l'ordre des colonnes. */
  players: string[];
  /** Numéros de la partie, pour que « Rejouer » refasse la même partie. */
  numbers: GameNumbers;
  /** Variante de la partie, gardée par « Rejouer » (évolution V1.5). */
  variant: Variant;
  /** Handicaps de la partie, dans l'ordre des joueurs, gardés par « Rejouer ». */
  closes?: number[];
  /**
   * Retire la dernière marque (sauvegarde et grille mises à jour, vibration et
   * clignotement de sa case) et la rend disponible pour « Rétablir ».
   */
  undo: () => void;
}

/** `live` : la victoire vient d'être obtenue (et non rouverte depuis une partie reprise). */
type VictoryCallback = (state: GameState, context: VictoryContext, live: boolean) => void;

let victoryCallback: VictoryCallback | null = null;

/**
 * Enregistre la fonction appelée quand la partie affichée a un gagnant : après
 * la marque qui donne la victoire, et dès l'affichage de l'écran si la partie
 * reprise est déjà gagnée (`live` vaut alors `false`). `null` retire la
 * fonction enregistrée.
 */
export function onVictory(cb: VictoryCallback | null): void {
  victoryCallback = cb;
}

/**
 * Écran de partie : grille des 7 cases de la partie (du plus grand numéro au
 * plus petit, Bull en bas ; 20 → 15 puis B en Classique) avec une colonne par
 * joueur et la ligne des scores en haut, boutons « Corriger », « Rétablir »
 * et « Quitter ».
 *
 * L'état est toujours recalculé depuis le journal sauvegardé. La grille est
 * construite une seule fois puis mise à jour sur place à chaque marque pour
 * que la marque s'affiche sans délai. Sans partie de Cricket sauvegardée valide,
 * retour à l'accueil.
 *
 * Les marques corrigées sont empilées pour « Rétablir » (évolution V1.2). Cette
 * pile vit seulement le temps de l'écran : elle n'est pas sauvegardée, donc
 * réafficher l'écran (reprise, relance de l'application) repart d'une pile vide.
 *
 * En Cut Throat (évolution V1.5), la variante de la sauvegarde est rappelée par
 * une ligne au-dessus de la grille, et les scores changés par une marque, une
 * correction ou un rétablissement clignotent : une marque en trop modifie le
 * score des adversaires, pas celui du joueur touché.
 *
 * Retour (Android) ouvre la fenêtre « Quitter » ({@link confirmQuit}).
 */
export function render(root: HTMLElement): void {
  const saved = loadGame();
  if (saved.status !== 'ok' || saved.game.game !== 'cricket') {
    navigate('home');
    return;
  }
  const { players, numbers, variant, closes } = saved.game;
  const { targets } = numbers;
  const log: Mark[] = [...saved.game.log];
  const compute = (): GameState => computeState(players.length, log, targets, variant, closes);
  /** Touches qui ferment un numéro pour le joueur `player`. */
  const closeOf = (player: number): number => closes?.[player] ?? USUAL_CLOSE;
  /** Marques corrigées, la dernière corrigée en fin de tableau. */
  const redoStack: Mark[] = [];

  const screen = document.createElement('section');
  screen.className = 'screen game';

  const table = document.createElement('table');
  table.className = 'board';

  const head = document.createElement('thead');
  const namesRow = document.createElement('tr');
  namesRow.append(document.createElement('td'));
  const nameLabels: HTMLElement[] = [];
  const closeLabels: HTMLElement[] = [];
  players.forEach((name, player) => {
    const th = document.createElement('th');
    th.scope = 'col';
    th.className = 'player-head';
    th.title = name;
    const label = document.createElement('span');
    label.className = 'player-head-label';
    label.textContent = name;
    th.append(label);
    if (closes) {
      // Une ligne pour tous, même vide : les noms restent à la même hauteur.
      const touches = document.createElement('small');
      touches.className = 'player-head-close';
      const text = players.length > ROOMY_PLAYERS ? fr.touchesShort : fr.touches;
      touches.textContent = closeOf(player) === USUAL_CLOSE ? '\u00a0' : text(closeOf(player));
      closeLabels.push(touches);
      th.append(touches);
    }
    nameLabels.push(label);
    namesRow.append(th);
  });
  const scoreRow = document.createElement('tr');
  scoreRow.className = 'score-row';
  const scoreLabel = document.createElement('th');
  scoreLabel.scope = 'row';
  scoreLabel.textContent = fr.score;
  scoreRow.append(scoreLabel);
  const scores = players.map((_, player) => {
    const td = document.createElement('td');
    td.className = 'score';
    td.dataset.player = String(player);
    scoreRow.append(td);
    return td;
  });
  head.append(namesRow, scoreRow);

  const body = document.createElement('tbody');
  const rows = new Map<Target, HTMLTableRowElement>();
  const cells = new Map<Target, HTMLButtonElement[]>();
  for (const target of targets) {
    const row = document.createElement('tr');
    row.dataset.target = String(target);
    const label = target === BULL ? fr.bull : String(target);
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = label;
    row.append(th);
    cells.set(
      target,
      players.map((name, player) => {
        const td = document.createElement('td');
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'cell';
        cell.dataset.player = String(player);
        cell.dataset.target = String(target);
        cell.setAttribute('aria-label', `${name}, ${label}`);
        td.append(cell);
        row.append(td);
        return cell;
      }),
    );
    rows.set(target, row);
    body.append(row);
  }
  table.append(head, body);

  /** Reporte l'état calculé sur la grille, en ne touchant que ce qui change. */
  const update = (state: GameState): void => {
    finishCounts();
    state.players.forEach((p, player) => {
      setText(scores[player], String(p.score));
      for (const target of targets) {
        const cell = cells.get(target)![player];
        const close = closeOf(player);
        const marks = String(Math.min(p.marks[target], close));
        if (cell.dataset.marks === marks) continue;
        const symbol = symbolFor(p.marks[target], close);
        cell.dataset.marks = marks;
        cell.dataset.symbol = SYMBOL_NAMES[symbol];
        cell.replaceChildren(symbol, markDrawing(p.marks[target], close) ?? '');
      }
    });
    for (const target of targets) {
      rows.get(target)!.classList.toggle('dead', isDeadTarget(state, target));
    }
  };

  const cellOf = ({ player, target }: Mark): HTMLButtonElement => cells.get(target)![player];

  /**
   * En Cut Throat, fait clignoter chaque score affiché qui diffère entre
   * `before` et `after` (adversaires crédités ou débités par une marque en
   * trop). Sans effet en Standard.
   */
  const flashScores = (before: GameState, after: GameState): void => {
    if (variant !== 'cutthroat') return;
    after.players.forEach((p, player) => {
      if (p.score !== before.players[player].score) flash(scores[player]);
    });
  };

  /** Réactions à la marque `entry` : trait ou cachet, points qui s'envolent, numéro qui s'éteint. */
  const react = (entry: Mark, before: GameState, after: GameState): void => {
    const cell = cellOf(entry);
    press(cell);
    const { player: by, target } = entry;
    drawMark(screen, cell, after.players[by].marks[target], closeOf(by), PLAYER_COLORS[by]);
    after.players.forEach((p, player) => {
      const from = before.players[player].score;
      if (p.score > from) scorePoints(screen, cell, scores[player], from, p.score, PLAYER_COLORS[player]);
    });
    if (isDeadTarget(after, entry.target)) turnOff(rows.get(entry.target)!);
  };

  /**
   * « Corriger » n'est utilisable que s'il y a une marque à retirer, et
   * « Rétablir » que s'il reste une marque corrigée.
   */
  const updateHistoryButtons = (): void => {
    undo.disabled = log.length === 0;
    redo.disabled = redoStack.length === 0;
  };

  /**
   * Ajoute une marque au journal, la sauvegarde et l'affiche avec clignotement
   * et vibration ; prévient de la victoire si elle la donne. Commun au toucher
   * d'une case et à « Rétablir ».
   */
  const addMark = (entry: Mark): void => {
    const before = compute();
    log.push(entry);
    saveGame({ players, log, numbers, variant, closes });
    publishGame(true);
    const state = compute();
    update(state);
    updateHistoryButtons();
    flash(cellOf(entry));
    flashScores(before, state);
    react(entry, before, state);
    vibrate();
    if (state.winner !== null) victoryCallback?.(state, context, true);
  };

  /**
   * Toucher d'une case : ignoré si la case est inerte ou la partie terminée ;
   * sinon la marque est ajoutée. Une nouvelle marque rend les marques
   * corrigées caduques : la pile de « Rétablir » est vidée.
   */
  const mark = (cell: HTMLButtonElement): void => {
    const player = Number(cell.dataset.player);
    const target = Number(cell.dataset.target) as Target;
    if (!isMarkAllowed(compute(), player, target)) return;
    redoStack.length = 0;
    addMark({ player, target });
  };

  /**
   * Retire la dernière marque du journal et l'empile pour « Rétablir », avec
   * le même retour qu'une marque (clignotement de sa case et vibration).
   * Sans effet sur une partie vierge.
   */
  const undoLast = (): void => {
    if (log.length === 0) return;
    const before = compute();
    const removed = log.pop()!;
    redoStack.push(removed);
    saveGame({ players, log, numbers, variant, closes });
    publishGame(false);
    const after = compute();
    update(after);
    updateHistoryButtons();
    flash(cellOf(removed));
    flashScores(before, after);
    vibrate();
  };

  /**
   * Remet au journal la dernière marque corrigée, comme une marque saisie
   * (rétablir la marque gagnante rouvre donc l'écran de victoire). Sans effet
   * si aucune marque n'a été corrigée. Le journal n'ayant pas changé depuis la
   * correction (toute nouvelle marque vide la pile), la marque reste permise.
   */
  const redoLast = (): void => {
    const restored = redoStack.pop();
    if (restored) addMark(restored);
  };

  const context: VictoryContext = { screen, players, numbers, variant, closes, undo: undoLast };

  table.addEventListener('click', (event) => {
    const cell = (event.target as Element).closest<HTMLButtonElement>('button.cell');
    if (cell) mark(cell);
  });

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
  updateHistoryButtons();
  const quit = button(fr.quit, 'button quit');
  quit.id = 'quit';
  quit.addEventListener('click', confirmQuit);
  const rules = rulesButton(() => ({ game: 'cricket', variant, solo: players.length === 1, handicap: closes !== undefined }));
  actions.append(undo, redo, quit, rules);

  if (variant === 'cutthroat') {
    const banner = document.createElement('p');
    banner.className = 'variant-banner';
    banner.textContent = fr.cutThroatBanner;
    screen.append(banner);
  }
  pressOnClick(actions);
  screen.append(table, actions);
  if (isNoelOn()) screen.append(snowEdge());
  root.append(screen);
  // Avant la victoire éventuelle, dont l'action de Retour passe devant.
  onBack(confirmQuit);
  // Les largeurs ne sont connues qu'une fois la grille dans le document.
  for (const label of nameLabels) fitText(label);
  for (const label of closeLabels) fitText(label, 12, 10);

  const state = compute();
  update(state);
  void keepScreenOn();
  if (state.winner !== null) victoryCallback?.(state, context, false);
}

/**
 * Fenêtre « Quitter » : continuer (ou Échap, Retour, ou toucher le fond), quitter en
 * gardant la partie pour la reprendre depuis l'accueil, ou l'abandonner.
 * L'abandon demande un second toucher (le libellé devient « Confirmer
 * l'abandon ? ») puis efface la sauvegarde : l'accueil ne propose plus de
 * reprise. Chaque ouverture repart d'un abandon non armé.
 */
export function confirmQuit(): void {
  /** Instant où l'abandon a été armé (0 = non armé). */
  let abandonArmedAt = 0;
  const close = openDialog({
    title: fr.quitTitle,
    message: fr.quitMessage,
    actions: [
      { label: fr.keepPlaying, kind: 'primary', id: 'keep-playing', onSelect: () => close() },
      {
        label: fr.quitForLater,
        id: 'quit-for-later',
        onSelect: () => {
          close();
          releaseScreen();
          navigate('home');
        },
      },
      {
        label: fr.abandonGame,
        kind: 'danger',
        id: 'abandon-game',
        onSelect: (button) => {
          if (abandonArmedAt === 0) {
            abandonArmedAt = Date.now();
            button.textContent = fr.abandonConfirm;
            return;
          }
          // Un double-toucher involontaire ne doit pas armer et confirmer d'un coup.
          if (Date.now() - abandonArmedAt < ABANDON_CONFIRM_DELAY_MS) return;
          close();
          releaseScreen();
          clearGame();
          navigate('home');
        },
      },
    ],
  });
}

function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

/**
 * Relance l'animation de clignotement en alternant deux classes aux
 * animations identiques : changer le nom de l'animation la redémarre sans
 * forcer de recalcul de mise en page.
 */
export function flash(cell: HTMLElement): void {
  const next = cell.classList.contains('flash-a') ? 'flash-b' : 'flash-a';
  cell.classList.remove('flash-a', 'flash-b');
  cell.classList.add(next);
}

function button(label: string, className: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = className;
  el.textContent = label;
  return el;
}
