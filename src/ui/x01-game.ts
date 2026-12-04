import { fr } from '../i18n/fr';
import { keepScreenOn, vibrate } from '../platform';
import { loadGame, saveX01Game } from '../storage';
import { computeX01, isPossibleVolley, needsDoubleConfirm } from '../x01/engine';
import type { X01Entry, X01PlayerState, X01Settings, X01State } from '../x01/types';
import { openDialog } from './dialog';
import { fitText } from './fit';
import { confirmQuit, flash } from './game';
import { icon } from './icons';
import { navigate } from './router';

/** Durée d'affichage de « Bust ! » sur la ligne du joueur (ms). */
const BUST_VISIBLE_MS = 1000;
/** Vibration plus longue qu'une saisie ordinaire pour signaler un bust (ms). */
const BUST_VIBRATION_MS = 200;
/** Nombre maximal de chiffres du total d'une volée (180 au plus). */
const VOLLEY_DIGITS = 3;
/** Touches du pavé de saisie par volée, ligne par ligne ; « Valider » complète la dernière. */
const VOLLEY_KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', 'back', '0'];

/** Ce que l'écran de partie X01 fournit à l'écran de victoire. */
export interface X01VictoryContext {
  /** Écran de partie, sur lequel la victoire s'affiche en surimpression. */
  screen: HTMLElement;
  /** Noms des joueurs, dans l'ordre de jeu. */
  players: string[];
  /** Réglages de la partie, pour que « Rejouer » refasse la même partie. */
  settings: X01Settings;
  /**
   * Retire la dernière saisie (sauvegarde et tableau mis à jour, vibration et
   * clignotement de la ligne du joueur) et la rend disponible pour « Rétablir ».
   */
  undo: () => void;
}

/** `live` : la victoire vient d'être obtenue (et non rouverte depuis une partie reprise). */
type X01VictoryCallback = (state: X01State, context: X01VictoryContext, live: boolean) => void;

let victoryCallback: X01VictoryCallback | null = null;

/**
 * Enregistre la fonction appelée quand la partie X01 affichée a un gagnant :
 * après la saisie qui donne la victoire, et dès l'affichage de l'écran si la
 * partie reprise est déjà gagnée (`live` vaut alors `false`). `null` retire la
 * fonction enregistrée.
 */
export function onX01Victory(cb: X01VictoryCallback | null): void {
  victoryCallback = cb;
}

/**
 * Moyenne par volée d'un joueur : points retenus ÷ volées terminées (un bust
 * compte 0 point, la volée gagnante compte comme une volée), à une décimale
 * avec virgule (« 60,0 ») ; « – » avant sa première volée.
 */
export function formatAverage(p: X01PlayerState): string {
  if (p.volleys === 0) return '–';
  return (p.points / p.volleys).toFixed(1).replace('.', ',');
}

/** Ligne des options actives (« Entrée double · Sortie double ») ; vide si aucune. */
function rulesText(settings: X01Settings): string {
  const rules: string[] = [];
  if (settings.doubleIn) rules.push(fr.doubleIn);
  if (settings.doubleOut) rules.push(fr.doubleOut);
  return rules.join(' · ');
}

/**
 * Écran de partie X01 (301, 501, 701 ou départ libre), affiché par le routeur
 * à la place de l'écran Cricket quand la partie sauvegardée est une partie X01.
 *
 * Affichage : la ligne des options actives (entrée / sortie double, absente
 * sans option), puis une ligne par joueur avec son nom (police ajustée par
 * `fitText`), son score restant en très grand et sa moyenne par volée. Le
 * joueur actif est mis en évidence (repère ▶) ; en entrée double, un joueur
 * pas encore ouvert porte la mention « pas encore ouvert ». Un bust affiche
 * « Bust ! » environ une seconde sur la ligne du joueur, avec une vibration
 * plus longue.
 *
 * Saisie par volée : un pavé numérique (3 chiffres au plus) et « Valider »,
 * désactivé pour un total impossible en 3 fléchettes ou supérieur à 180. Un
 * total qui amène pile à zéro en sortie double demande « Fini sur un double ? » :
 * Oui gagne, Non est un bust, fermer la fenêtre autrement n'enregistre rien et
 * laisse le total dans le pavé. En saisie par fléchette, aucun pavé n'est
 * encore affiché.
 *
 * L'état est toujours recalculé depuis le journal sauvegardé ; l'écran est
 * construit une seule fois puis mis à jour sur place. Chaque saisie est
 * sauvegardée aussitôt. « Corriger » retire la dernière saisie, y compris
 * d'un joueur précédent (la main lui revient) et l'empile pour « Rétablir » ;
 * toute nouvelle saisie vide cette pile, qui n'est pas sauvegardée. Chaque
 * saisie, correction ou rétablissement fait clignoter la ligne du joueur
 * concerné et vibrer l'appareil. Sans partie X01 sauvegardée valide, retour
 * à l'accueil.
 */
export function render(root: HTMLElement): void {
  const saved = loadGame();
  if (saved.status !== 'ok' || saved.game.game !== 'x01') {
    navigate('home');
    return;
  }
  const { players, settings } = saved.game;
  const log: X01Entry[] = [...saved.game.log];
  /** Saisies corrigées, la dernière corrigée en fin de tableau. */
  const redoStack: X01Entry[] = [];
  const compute = (): X01State => computeX01(players.length, settings, log);

  const screen = document.createElement('section');
  screen.className = 'screen x01';

  const rules = rulesText(settings);
  if (rules) {
    const line = document.createElement('p');
    line.className = 'x01-rules';
    line.textContent = rules;
    screen.append(line);
  }

  const board = document.createElement('ol');
  board.className = 'x01-board';
  const rows = players.map((name, player) => {
    const li = document.createElement('li');
    li.className = 'x01-player';
    li.dataset.player = String(player);
    const marker = document.createElement('span');
    marker.className = 'x01-marker';
    marker.setAttribute('aria-hidden', 'true');
    const nameBox = document.createElement('span');
    nameBox.className = 'x01-name-box';
    const label = document.createElement('span');
    label.className = 'x01-name';
    label.textContent = name;
    label.title = name;
    nameBox.append(label);
    const pending = document.createElement('span');
    pending.className = 'x01-pending';
    pending.textContent = fr.notOpened;
    const remaining = document.createElement('span');
    remaining.className = 'x01-remaining';
    const averageBox = document.createElement('span');
    averageBox.className = 'x01-average-box';
    const averageLabel = document.createElement('span');
    averageLabel.className = 'x01-average-label';
    averageLabel.textContent = fr.average;
    const average = document.createElement('span');
    average.className = 'x01-average';
    averageBox.append(averageLabel, ' ', average);
    const bust = document.createElement('span');
    bust.className = 'x01-bust';
    bust.textContent = fr.bust;
    bust.hidden = true;
    li.append(marker, nameBox, remaining, averageBox, bust);
    board.append(li);
    return { li, marker, nameBox, label, pending, remaining, average, bust };
  });
  /** Minuteries qui masquent « Bust ! », une par joueur. */
  const bustTimers: (ReturnType<typeof setTimeout> | undefined)[] = players.map(() => undefined);

  /** Affiche « Bust ! » sur la ligne de `player` pendant {@link BUST_VISIBLE_MS}. */
  const showBust = (player: number): void => {
    clearTimeout(bustTimers[player]);
    rows[player].bust.hidden = false;
    bustTimers[player] = setTimeout(() => {
      rows[player].bust.hidden = true;
    }, BUST_VISIBLE_MS);
  };

  const hideBusts = (): void => {
    rows.forEach((row, player) => {
      clearTimeout(bustTimers[player]);
      row.bust.hidden = true;
    });
  };

  /** Total de la volée en cours de saisie (chiffres tapés, vide au départ). */
  let digits = '';
  const pad = settings.input === 'volley' ? buildVolleyPad() : null;

  /** Reporte l'état calculé sur l'écran, en ne touchant que ce qui change. */
  const update = (state: X01State): void => {
    state.players.forEach((p, player) => {
      const row = rows[player];
      const active = player === state.current;
      row.li.classList.toggle('active', active);
      setText(row.marker, active ? '▶' : '');
      setText(row.remaining, String(p.remaining));
      setText(row.average, formatAverage(p));
      if (p.opened) row.pending.remove();
      else if (!row.pending.isConnected) row.nameBox.append(row.pending);
    });
    if (pad) {
      pad.hint.hidden = state.winner !== null || state.players[state.current].opened;
      updatePad(state);
    }
  };

  /** Reporte le total tapé et l'état de « Valider » (total possible, partie en cours). */
  const updatePad = (state: X01State): void => {
    if (!pad) return;
    setText(pad.display, digits);
    pad.submit.disabled = digits === '' || state.winner !== null || !isPossibleVolley(Number(digits));
  };

  /**
   * « Corriger » n'est utilisable que s'il y a une saisie à retirer, et
   * « Rétablir » que s'il reste une saisie corrigée.
   */
  const updateHistoryButtons = (): void => {
    undo.disabled = log.length === 0;
    redo.disabled = redoStack.length === 0;
  };

  /**
   * Ajoute une saisie au journal, la sauvegarde et l'affiche avec
   * clignotement de la ligne du joueur et vibration (plus longue et « Bust ! »
   * en cas de bust) ; prévient de la victoire si elle la donne. Commun à
   * « Valider » et à « Rétablir ».
   */
  const addEntry = (entry: X01Entry): void => {
    const player = compute().current;
    log.push(entry);
    saveX01Game({ players, settings, log });
    const state = compute();
    update(state);
    updateHistoryButtons();
    flash(rows[player].li);
    if (state.lastBust) {
      showBust(player);
      vibrate(BUST_VIBRATION_MS);
    } else {
      vibrate();
    }
    if (state.winner !== null) victoryCallback?.(state, context, true);
  };

  /**
   * Nouvelle saisie : rend les saisies corrigées caduques (pile de
   * « Rétablir » vidée), vide le pavé et ajoute la saisie.
   */
  const enter = (entry: X01Entry): void => {
    redoStack.length = 0;
    digits = '';
    addEntry(entry);
  };

  /**
   * « Valider » : enregistre le total tapé s'il est possible. S'il amène pile
   * à zéro en sortie double, demande d'abord « Fini sur un double ? » ; fermer
   * la fenêtre sans répondre (Échap, toucher le fond) n'enregistre rien et
   * laisse le total dans le pavé.
   */
  const submitVolley = (): void => {
    const state = compute();
    const total = Number(digits);
    if (digits === '' || state.winner !== null || !isPossibleVolley(total)) return;
    if (!needsDoubleConfirm(state, settings, total)) {
      enter({ kind: 'volley', total });
      return;
    }
    const close = openDialog({
      title: fr.doubleFinishTitle,
      actions: [
        {
          label: fr.yes,
          kind: 'primary',
          id: 'double-finish-yes',
          onSelect: () => {
            close();
            enter({ kind: 'volley', total, doubleFinish: true });
          },
        },
        {
          label: fr.no,
          id: 'double-finish-no',
          onSelect: () => {
            close();
            enter({ kind: 'volley', total, doubleFinish: false });
          },
        },
      ],
    });
  };

  /**
   * Retire la dernière saisie du journal et l'empile pour « Rétablir », avec
   * clignotement de la ligne du joueur qui reprend la main et vibration.
   * Masque « Bust ! ». Sans effet sur une partie vierge.
   */
  const undoLast = (): void => {
    if (log.length === 0) return;
    redoStack.push(log.pop()!);
    saveX01Game({ players, settings, log });
    const state = compute();
    hideBusts();
    update(state);
    updateHistoryButtons();
    flash(rows[state.current].li);
    vibrate();
  };

  /**
   * Remet au journal la dernière saisie corrigée, comme une saisie validée
   * (rétablir la volée gagnante rouvre donc l'écran de victoire, rétablir un
   * bust réaffiche « Bust ! »). Sans effet si aucune saisie n'a été corrigée.
   */
  const redoLast = (): void => {
    const restored = redoStack.pop();
    if (restored) addEntry(restored);
  };

  const context: X01VictoryContext = { screen, players, settings, undo: undoLast };

  /** Pavé de saisie par volée : total tapé, chiffres, effacement, « Valider » et aide d'entrée double. */
  function buildVolleyPad() {
    const box = document.createElement('div');
    box.className = 'volley-pad';
    const line = document.createElement('p');
    line.className = 'volley-line';
    const display = document.createElement('output');
    display.className = 'volley-display';
    line.append(`${fr.volley} : `, display);
    const hint = document.createElement('p');
    hint.className = 'volley-hint';
    hint.textContent = fr.countFromDouble;
    const keys = document.createElement('div');
    keys.className = 'volley-keys';
    for (const k of VOLLEY_KEYS) {
      const el = button(k === 'back' ? '⌫' : k, 'button key');
      el.dataset.key = k;
      if (k === 'back') el.setAttribute('aria-label', fr.erase);
      keys.append(el);
    }
    const submit = button(fr.validate, 'button volley-submit');
    keys.append(submit);
    keys.addEventListener('click', (event) => {
      const key = (event.target as Element).closest<HTMLButtonElement>('button.key');
      if (!key) return;
      const k = key.dataset.key!;
      if (k === 'back') digits = digits.slice(0, -1);
      else if (digits === '0') digits = k;
      else if (digits.length < VOLLEY_DIGITS) digits += k;
      updatePad(compute());
    });
    submit.addEventListener('click', () => submitVolley());
    box.append(line, hint, keys);
    return { box, display, hint, submit };
  }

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
  actions.append(undo, redo, quit);

  screen.append(board);
  if (pad) screen.append(pad.box);
  screen.append(actions);
  root.append(screen);

  const state = compute();
  update(state);
  // Les largeurs ne sont connues qu'une fois le tableau dans le document et
  // les scores affichés (ils réduisent la colonne des noms).
  for (const row of rows) fitText(row.label);
  void keepScreenOn();
  if (state.winner !== null) victoryCallback?.(state, context, false);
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
