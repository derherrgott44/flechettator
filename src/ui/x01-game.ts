import { fr } from '../i18n/fr';
import { isNoelOn } from '../noel';
import { keepScreenOn, vibrate } from '../platform';
import { loadGame, loadX01Preferences, saveX01Game, saveX01Preferences } from '../storage';
import { publishGame } from '../tv/publish';
import { computeX01, dartLabel, isPossibleVolley, isValidDart, needsDoubleConfirm } from '../x01/engine';
import { finishLabel, suggestFinishes } from '../x01/finish';
import type { Dart, X01Entry, X01Input, X01PlayerState, X01Settings, X01State } from '../x01/types';
import { onBack } from './back';
import { openDialog } from './dialog';
import { fitText } from './fit';
import { confirmQuit, flash } from './game';
import { finishCounts, pressOnClick } from './effects';
import { icon } from './icons';
import { snowEdge } from './noel-decor';
import { PLAYER_COLORS } from './player-colors';
import { navigate } from './router';
import { rulesButton } from './rules';
import { showVolleyMessage } from './volley-message';
import { passTurn, throwDart } from './x01-effects';

/** Vibration plus longue qu'une saisie ordinaire pour signaler un bust (ms). */
const BUST_VIBRATION_MS = 200;
/** Nombre maximal de chiffres du total d'une volée (180 au plus). */
const VOLLEY_DIGITS = 3;
/**
 * Touches du pavé de saisie par volée, ligne par ligne, chiffres en ordre
 * croissant (1 2 3 en haut, décision PO) ; « Valider » complète la dernière.
 */
const VOLLEY_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0'];
/** Nombre de joueurs au-delà duquel les lignes en attente peuvent être réduites (`styles.css`). */
const MAX_FULL_ROWS = 4;
/** Nombre de fléchettes d'une volée. */
const DARTS_PER_VOLLEY = 3;
/** Modificateurs de la saisie par fléchette (double, triple), dans l'ordre d'affichage. */
const MODIFIERS = [
  { multiplier: 2, label: fr.double },
  { multiplier: 3, label: fr.triple },
] as const;

/** Ce que l'écran de partie X01 fournit à l'écran de victoire. */
export interface X01VictoryContext {
  /** Écran de partie, sur lequel la victoire s'affiche en surimpression. */
  screen: HTMLElement;
  /** Noms des joueurs, dans l'ordre de jeu. */
  players: string[];
  /** Journal de la partie, pour ses temps forts. */
  log: readonly X01Entry[];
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

/**
 * Fléchette correspondant à une touche du pavé de saisie par fléchette :
 * `segment` est le `data-segment` de la touche (« 0 » à « 20 », « 25 » ou
 * « 50 »). Seuls les numéros 1 à 20 prennent `multiplier` ; 0 (raté), 25 et
 * 50 l'ignorent (50 est le bull central, un double).
 */
function dartOf(segment: string, multiplier: 1 | 2 | 3): Dart {
  if (segment === '50') return { kind: 'dart', segment: 25, multiplier: 2 };
  if (segment === '25' || segment === '0') return { kind: 'dart', segment: Number(segment), multiplier: 1 };
  return { kind: 'dart', segment: Number(segment), multiplier };
}

/**
 * Journal arrêté juste avant la volée en cours, dont les `darts` dernières
 * fléchettes valides sont celles de la volée (les entrées que le moteur ignore
 * n'en font pas partie et sont sautées). Invariant : `darts` (les fléchettes
 * de la volée calculées par le moteur depuis ce journal) ne dépasse jamais le
 * nombre de fléchettes valides du journal ; la borne sur l'index 0 n'est
 * qu'une garde.
 */
function logBeforeVolley(log: readonly X01Entry[], darts: number): readonly X01Entry[] {
  let end = log.length;
  let left = darts;
  while (left > 0 && end > 0) {
    end -= 1;
    const entry = log[end];
    if (entry.kind === 'dart' && isValidDart(entry)) left -= 1;
  }
  return log.slice(0, end);
}

/** Libellés des fléchettes de la volée en cours, « – » pour celles qui restent (« T20 · 5 · – »). */
function dartsText(darts: readonly Dart[]): string {
  return Array.from({ length: DARTS_PER_VOLLEY }, (_, i) => (darts[i] ? dartLabel(darts[i]) : '–')).join(' · ');
}

/** Rappel des options actives (« Entrée double · Sortie double · Handicap ») ; vide si aucune. */
function rulesText(settings: X01Settings): string {
  const rules: string[] = [];
  if (settings.doubleIn) rules.push(fr.doubleIn);
  if (settings.doubleOut) rules.push(fr.doubleOut);
  if (settings.starts) rules.push(fr.handicap);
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
 * pas encore ouvert porte la mention « pas encore ouvert ». Sous le nom de
 * chaque autre joueur, sa dernière volée (« dern. volée 100 », « dern. volée
 * Bust ») ; rien avant sa première volée, donc jamais en solo. À 5 et 6
 * joueurs sur un écran peu haut, la feuille de style (`.count-5`, `.count-6`)
 * réduit les autres joueurs à une ligne : nom, score, et moyenne ou « pas
 * encore ouvert ».
 *
 * Fin de volée : le score de la volée (ou « Bust ! », avec une vibration plus
 * longue) s'affiche 2 secondes en plein écran, à la couleur du joueur, dans
 * les deux modes de saisie (voir `showVolleyMessage`) ; un toucher le ferme
 * plus tôt sans rien saisir. Pas de message pour la volée gagnante, ni après
 * « Corriger », ni à la reprise d'une partie ; « Rétablir » l'affiche si la
 * saisie remise termine une volée.
 *
 * Mode de saisie (décision PO, après essai) : ce n'est pas un réglage de la
 * partie. Le pavé affiché à l'ouverture est celui du dernier mode utilisé sur
 * l'appareil (`X01Preferences.input`). On en change entre deux volées par la
 * touche de changement de saisie que porte chaque pavé (« Volée » à côté de
 * Double / Triple, « Fléchettes » à droite du total de la volée) : elle est
 * désactivée dès qu'une volée est commencée fléchette par fléchette et une
 * fois la partie gagnée. Changer de mode n'écrit rien dans le journal
 * (Corriger / Rétablir inchangés), mémorise le mode, vide le total en cours de
 * frappe et remet le modificateur à simple. Si la volée en cours a déjà des
 * fléchettes alors que le pavé de la volée est affiché (reprise de partie,
 * « Corriger » ou « Rétablir » qui rouvre une volée saisie par fléchette),
 * l'écran repasse en mode fléchettes, sans le mémoriser (seul un geste sur la
 * touche mémorise) : un total serait ignoré par le moteur. Les deux pavés sont
 * construits une fois ; un seul est visible.
 *
 * Saisie par volée : un pavé numérique (3 chiffres au plus) et « Valider »,
 * désactivé pour un total impossible en 3 fléchettes ou supérieur à 180. Un
 * total qui amène pile à zéro en sortie double demande « Fini sur un double ? » :
 * Oui gagne, Non est un bust, fermer la fenêtre autrement n'enregistre rien et
 * laisse le total dans le pavé.
 *
 * Saisie par fléchette : « Double » / « Triple » (modificateur de la
 * prochaine touche, simple état d'écran ni sauvegardé ni journalisé, qui se
 * désactive après chaque saisie, correction ou rétablissement, ou quand on le
 * retouche), les numéros 1 à 20, « 0 » (une fléchette ratée), « 25 »,
 * « 50 » et « Fin de volée » (complète la volée par des ratés, y compris quand aucune fléchette n'a
 * touché la cible). Chaque fléchette est une saisie ; le
 * moteur décide du bust, de l'entrée et de la sortie double. La ligne du
 * joueur actif garde son score de début de volée et montre les fléchettes
 * déjà lancées et le score qu'il lui resterait.
 *
 * Suggestions de finish : quand le joueur actif peut finir avec les fléchettes
 * qui lui restent, jusqu'à 3 choix sont empilés à droite de son score, le
 * meilleur en haut ; sa moyenne passe alors sous son nom. Ils suivent chaque
 * fléchette, correction ou rétablissement ; en saisie par volée, ils restent
 * ceux du début de la volée. Rien avant l'ouverture en entrée double, ni une
 * fois la partie gagnée.
 *
 * L'état est toujours recalculé depuis le journal sauvegardé ; l'écran est
 * construit une seule fois puis mis à jour sur place. Chaque saisie est
 * sauvegardée aussitôt. « Corriger » retire la dernière saisie, y compris
 * d'un joueur précédent (la main lui revient) et l'empile pour « Rétablir » ;
 * toute nouvelle saisie vide cette pile, qui n'est pas sauvegardée. Chaque
 * saisie, correction ou rétablissement fait clignoter la ligne du joueur
 * concerné et vibrer l'appareil. Sans partie X01 sauvegardée valide, retour
 * à l'accueil.
 *
 * Retour (Android) ouvre la fenêtre « Quitter », comme au Cricket.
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

  /** Mode de saisie affiché (voir {@link useMode}). */
  let mode: X01Input = loadX01Preferences().input;

  const rules = rulesText(settings);
  if (rules) {
    const line = document.createElement('p');
    line.className = 'x01-rules';
    line.textContent = rules;
    screen.append(line);
  }

  const board = document.createElement('ol');
  board.className = `x01-board count-${players.length}`;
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
    const lastVolley = document.createElement('span');
    lastVolley.className = 'x01-last-volley';
    const lastVolleyLabel = document.createElement('span');
    lastVolleyLabel.className = 'x01-last-volley-label';
    lastVolleyLabel.textContent = fr.lastVolley;
    const lastVolleyScore = document.createElement('span');
    lastVolleyScore.className = 'x01-last-volley-score';
    lastVolley.append(lastVolleyLabel, ' ', lastVolleyScore);
    li.append(marker, nameBox, remaining, averageBox);
    board.append(li);
    return { li, marker, nameBox, label, pending, remaining, averageBox, average, lastVolley, lastVolleyScore };
  });
  /** Ferme le message de fin de volée en cours, s'il y en a un. */
  let closeMessage = (): void => {};
  /** Zone, vide au départ, qui annonce chaque fin de volée aux lecteurs d'écran. */
  const volleyStatus = document.createElement('div');
  volleyStatus.className = 'volley-status';
  volleyStatus.setAttribute('role', 'status');

  /** Total de la volée en cours de saisie (chiffres tapés, vide au départ). */
  let digits = '';
  const pad = buildVolleyPad();
  /** Modificateur de la prochaine fléchette (1 : aucun). */
  let multiplier: 1 | 2 | 3 = 1;
  const dartPad = buildDartPad();
  const volleyLine = buildVolleyLine();
  const finishBox = document.createElement('span');
  finishBox.className = 'x01-finishes';
  finishBox.setAttribute('role', 'img');
  /** Ligne qui porte les suggestions de finish, `null` si aucune n'est affichée. */
  let finishRow: (typeof rows)[number] | null = null;
  /** Joueur actif lors du dernier ajustement des noms (voir {@link refitNames}). */
  let fittedFor: number | null = null;

  /**
   * Passe au mode de saisie `next` : vide le total en cours de frappe et remet
   * le modificateur à simple. Ne mémorise rien et n'écrit rien dans le
   * journal ; l'affichage est mis à jour par l'appelant.
   */
  const useMode = (next: X01Input): void => {
    mode = next;
    digits = '';
    multiplier = 1;
  };

  /**
   * Touche de changement de saisie : change de mode entre deux volées et
   * mémorise le mode sur l'appareil (seul ce geste le mémorise). Sans effet
   * sur le mode déjà affiché, pendant une volée commencée ou une fois la
   * partie gagnée (la touche est alors désactivée).
   */
  const switchMode = (next: X01Input): void => {
    const state = compute();
    if (next === mode || state.darts.length > 0 || state.winner !== null) return;
    useMode(next);
    saveX01Preferences({ ...loadX01Preferences(), input: next });
    update(state);
  };

  /**
   * Score du joueur actif au début de sa volée, affiché en grand pendant la
   * saisie par fléchette (le moteur a déjà déduit les fléchettes qui
   * comptent) : obtenu en rejouant le journal sans les fléchettes de la volée.
   */
  const volleyStartRemaining = (state: X01State): number => {
    const p = state.players[state.current];
    if (state.darts.length === 0) return p.remaining;
    const before = computeX01(players.length, settings, logBeforeVolley(log, state.darts.length));
    return before.players[state.current].remaining;
  };

  /**
   * Reporte l'état calculé sur l'écran, en ne touchant que ce qui change.
   * Termine d'abord les nombres qui défilent encore.
   * Repasse en mode fléchettes, sans le mémoriser, si la volée en cours en a
   * déjà (voir {@link render}).
   */
  const update = (state: X01State): void => {
    finishCounts();
    if (state.darts.length > 0 && mode !== 'dart') useMode('dart');
    state.players.forEach((p, player) => {
      const row = rows[player];
      const active = player === state.current;
      row.li.classList.toggle('active', active);
      setText(row.marker, active ? '▶' : '');
      const shown = active ? volleyStartRemaining(state) : p.remaining;
      setText(row.remaining, String(shown));
      setText(row.average, formatAverage(p));
      if (p.opened) row.pending.remove();
      else if (!row.pending.isConnected) row.nameBox.append(row.pending);
      // Pas encore ouvert : la mention occupe la place, et aucun point n'a compté.
      if (active || !p.lastVolley || !p.opened) {
        row.lastVolley.remove();
      } else {
        setText(row.lastVolleyScore, p.lastVolley.bust ? fr.lastVolleyBust : String(p.lastVolley.points));
        if (!row.lastVolley.isConnected) row.nameBox.append(row.lastVolley);
      }
    });
    pad.box.hidden = mode !== 'volley';
    dartPad.box.hidden = mode !== 'dart';
    pad.hint.hidden = state.winner !== null || state.players[state.current].opened;
    updatePad(state);
    updateVolleyLine(state);
    updateFinishes(state);
    refitNames(state);
    updateDartPad(state);
  };

  /**
   * À 5 et 6 joueurs, réajuste la police des noms quand le joueur actif
   * change : sa ligne, plus grande que les autres sur un écran peu haut,
   * laisse moins de place au nom. À 4 joueurs et moins, les lignes ont toutes
   * la même mise en page et les noms gardent leur taille de départ.
   */
  const refitNames = (state: X01State): void => {
    if (players.length <= MAX_FULL_ROWS || state.current === fittedFor) return;
    fittedFor = state.current;
    for (const row of rows) fitText(row.label);
  };

  /**
   * Touches de changement de saisie désactivées pendant une volée commencée et
   * après la victoire. Appelée par {@link updateDartPad}, après qu'il a réglé
   * les touches du pavé des fléchettes sur la seule victoire.
   */
  const updateModeSwitches = (state: X01State): void => {
    const locked = state.darts.length > 0 || state.winner !== null;
    pad.modeSwitch.disabled = locked;
    dartPad.modeSwitch.disabled = locked;
  };

  /**
   * Place sur la ligne du joueur actif les fléchettes de sa volée (sous son
   * nom) et le score qu'il lui resterait (sous sa moyenne) : le moteur ne
   * retient que les fléchettes qui comptent, rien avant l'ouverture en entrée
   * double. Retirés en mode volée et une fois la partie gagnée.
   */
  const updateVolleyLine = (state: X01State): void => {
    if (mode !== 'dart' || state.winner !== null) {
      volleyLine.darts.remove();
      volleyLine.projectedBox.remove();
      return;
    }
    const row = rows[state.current];
    if (volleyLine.darts.parentElement !== row.nameBox) row.label.after(volleyLine.darts);
    if (volleyLine.projectedBox.parentElement !== row.averageBox) row.averageBox.append(volleyLine.projectedBox);
    setText(volleyLine.darts, dartsText(state.darts));
    setText(volleyLine.projected, String(state.players[state.current].remaining));
  };

  /**
   * Place les suggestions de finish à droite du score du joueur actif, et sa
   * moyenne (avec le score qui resterait) sous son nom. Sans finish possible,
   * ou quand la main passe, la moyenne reprend sa colonne. La police du nom
   * est réajustée dès que les choix changent : leur largeur fixe la sienne.
   */
  const updateFinishes = (state: X01State): void => {
    const p = state.players[state.current];
    const routes =
      p.opened && state.winner === null
        ? suggestFinishes(p.remaining, DARTS_PER_VOLLEY - state.darts.length, settings.doubleOut)
        : [];
    const row = routes.length > 0 ? rows[state.current] : null;
    if (finishRow && finishRow !== row) {
      finishBox.remove();
      finishRow.li.classList.remove('has-finish');
      finishRow.li.append(finishRow.averageBox);
      fitText(finishRow.label);
    }
    const moved = finishRow !== row;
    finishRow = row;
    if (!row) return;
    if (moved) {
      row.li.classList.add('has-finish');
      row.remaining.after(finishBox);
      row.nameBox.append(row.averageBox);
    }
    const label = fr.finishes(
      routes.map((route) => route.map((d) => fr.finishDart(d.segment, d.multiplier)).join(', ')),
    );
    if (!moved && finishBox.getAttribute('aria-label') === label) return;
    finishBox.setAttribute('aria-label', label);
    finishBox.replaceChildren(
      ...routes.map((route) => {
        const el = document.createElement('span');
        el.className = 'x01-finish';
        el.textContent = finishLabel(route);
        return el;
      }),
    );
    fitText(row.label);
  };

  /**
   * Reporte le modificateur choisi ; touches désactivées une fois la partie
   * gagnée, touches de changement de saisie aussi pendant une volée commencée.
   */
  const updateDartPad = (state: X01State): void => {
    for (const el of dartPad.modifiers) {
      el.setAttribute('aria-pressed', String(Number(el.dataset.multiplier) === multiplier));
    }
    for (const el of dartPad.box.querySelectorAll('button')) el.disabled = state.winner !== null;
    updateModeSwitches(state);
  };

  /** Reporte le total tapé et l'état de « Valider » (total possible, partie en cours). */
  const updatePad = (state: X01State): void => {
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
   * clignotement de la ligne du joueur et vibration (plus longue en cas de
   * bust) ; affiche le message de fin de volée si elle termine une volée sans
   * donner la victoire, prévient de la victoire si elle la donne. Ferme le
   * message précédent et désactive le modificateur de la saisie par fléchette.
   * Commun à « Valider », aux touches de la saisie par fléchette et à
   * « Rétablir ».
   */
  const addEntry = (entry: X01Entry): void => {
    const before = compute();
    const player = before.current;
    closeMessage();
    log.push(entry);
    multiplier = 1;
    saveX01Game({ players, settings, log });
    publishGame(true);
    const state = compute();
    update(state);
    updateHistoryButtons();
    flash(rows[player].li);
    if (state.lastBust) vibrate(BUST_VIBRATION_MS);
    else vibrate();
    if (state.winner !== null) {
      victoryCallback?.(state, context, true);
      return;
    }
    const { volleys, lastVolley, remaining, opened } = state.players[player];
    if (lastVolley && volleys > before.players[player].volleys) {
      const next = rows[state.current];
      closeMessage = showVolleyMessage(
        screen,
        volleyStatus,
        { name: players[player], ...lastVolley, opened, remaining, color: PLAYER_COLORS[player] },
        () => passTurn(next.li, next.nameBox),
      );
    } else if (state.darts.length > 0) {
      throwDart(volleyLine.darts, state.darts.length - 1, volleyLine.projected, before.players[player].remaining, remaining);
    }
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
   * Ferme le message de fin de volée et désactive le modificateur de la saisie
   * par fléchette. Sans effet sur une partie vierge.
   */
  const undoLast = (): void => {
    if (log.length === 0) return;
    redoStack.push(log.pop()!);
    multiplier = 1;
    saveX01Game({ players, settings, log });
    publishGame(false);
    const state = compute();
    closeMessage();
    update(state);
    updateHistoryButtons();
    flash(rows[state.current].li);
    vibrate();
  };

  /**
   * Remet au journal la dernière saisie corrigée, comme une saisie validée
   * (rétablir la volée gagnante rouvre donc l'écran de victoire, rétablir un
   * bust réaffiche le message « Bust ! »). Sans effet si aucune saisie n'a été corrigée.
   */
  const redoLast = (): void => {
    const restored = redoStack.pop();
    if (restored) addEntry(restored);
  };

  const context: X01VictoryContext = { screen, players, log, settings, undo: undoLast };

  /**
   * Pavé de saisie par volée : total tapé avec, à sa droite, la touche
   * « Fléchettes », puis l'aide d'entrée double, les chiffres, l'effacement
   * et « Valider ».
   */
  function buildVolleyPad() {
    const box = document.createElement('div');
    box.className = 'volley-pad';
    const head = document.createElement('div');
    head.className = 'volley-head';
    const line = document.createElement('p');
    line.className = 'volley-line';
    const display = document.createElement('output');
    display.className = 'volley-display';
    line.append(`${fr.volley} : `, display);
    const modeSwitch = modeSwitchButton('dart', 'dart', fr.switchToDart, fr.switchToDartLabel);
    head.append(line, modeSwitch);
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
    box.append(head, hint, keys);
    return { box, display, hint, submit, modeSwitch };
  }

  /**
   * Pavé de saisie par fléchette : « Double », « Triple » et la touche
   * « Volée » au-dessus des numéros 1 à 20 (5 colonnes), puis « 0 », « 25 »,
   * « 50 » et « Fin de volée ». Une touche n'enregistre rien une fois la partie gagnée.
   */
  function buildDartPad() {
    const box = document.createElement('div');
    box.className = 'dart-pad';
    const modifierLine = document.createElement('div');
    modifierLine.className = 'dart-modifiers';
    const modifiers = MODIFIERS.map(({ multiplier: m, label }) => {
      const el = button(label, 'button modifier');
      el.dataset.multiplier = String(m);
      el.setAttribute('aria-pressed', 'false');
      el.addEventListener('click', () => {
        multiplier = multiplier === m ? 1 : m;
        updateDartPad(compute());
      });
      return el;
    });
    const modeSwitch = modeSwitchButton('volley', 'keypad', fr.switchToVolley, fr.switchToVolleyLabel);
    modifierLine.append(...modifiers, modeSwitch);
    const keys = document.createElement('div');
    keys.className = 'dart-keys';
    const segments = [...Array.from({ length: 20 }, (_, i) => String(i + 1)), '0', '25', '50'];
    for (const s of segments) {
      const el = button(s, 'button segment');
      el.dataset.segment = s;
      if (s === '0') el.setAttribute('aria-label', fr.missedDart);
      keys.append(el);
    }
    const end = button(fr.endVolley, 'button end-volley');
    keys.append(end);
    keys.addEventListener('click', (event) => {
      const key = (event.target as Element).closest<HTMLButtonElement>('button.segment');
      if (!key || compute().winner !== null) return;
      enter(dartOf(key.dataset.segment!, multiplier));
    });
    end.addEventListener('click', () => {
      if (compute().winner === null) enter({ kind: 'end' });
    });
    box.append(modifierLine, keys);
    return { box, modifiers, modeSwitch };
  }

  /**
   * Touche de changement de saisie d'un pavé, qui passe au mode `target`
   * (`data-input`) : picto `iconName` devant le libellé court `label` ;
   * `ariaLabel` dit l'action en entier.
   */
  function modeSwitchButton(
    target: X01Input,
    iconName: 'dart' | 'keypad',
    label: string,
    ariaLabel: string,
  ): HTMLButtonElement {
    const el = button(label, 'button mode-switch');
    el.prepend(icon(iconName));
    el.dataset.input = target;
    el.setAttribute('aria-label', ariaLabel);
    el.addEventListener('click', () => switchMode(target));
    return el;
  }

  /** Fléchettes de la volée en cours et score qui resterait, affichés sur la ligne du joueur actif. */
  function buildVolleyLine() {
    const darts = document.createElement('span');
    darts.className = 'x01-darts';
    const projectedBox = document.createElement('span');
    projectedBox.className = 'x01-projected-box';
    const arrow = document.createElement('span');
    arrow.className = 'x01-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '→';
    const projected = document.createElement('span');
    projected.className = 'x01-projected';
    projectedBox.append(arrow, ' ', projected);
    return { darts, projectedBox, projected };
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
  actions.append(undo, redo, quit, rulesButton(() => ({ game: 'x01', settings })));

  for (const box of [pad.box, dartPad.box, actions]) pressOnClick(box);
  screen.append(board, pad.box, dartPad.box, actions, volleyStatus);
  if (isNoelOn()) screen.append(snowEdge());
  root.append(screen);
  // Avant la victoire éventuelle, dont l'action de Retour passe devant.
  onBack(confirmQuit);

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
