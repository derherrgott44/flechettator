import { drawTargets, type GameNumbers } from '../cricket/numbers';
import type { GameState } from '../cricket/types';
import { fr } from '../i18n/fr';
import { keepScreenOn, releaseScreen } from '../platform';
import { clearGame, loadRandomOrder, saveGame, saveX01Game } from '../storage';
import { publishDraw } from '../tv/publish';
import type { X01State } from '../x01/types';
import { onBack } from './back';
import { launchConfetti } from './confetti';
import { animateDraw, drawList, drawOrder, revealOrder } from './draw';
import type { VictoryContext } from './game';
import { icon } from './icons';
import { normalizeNames } from './players';
import { navigate } from './router';
import { formatAverage, type X01VictoryContext } from './x01-game';

/** Ce que la fenêtre de victoire commune reçoit de chaque jeu. */
interface VictoryPanel {
  /** Écran de partie, sur lequel la victoire s'affiche en surimpression. */
  screen: HTMLElement;
  /** Noms des joueurs, dans l'ordre de jeu. */
  players: string[];
  /** Indice du gagnant dans `players`. */
  winner: number;
  /** Titre de la liste des joueurs (« Scores finaux », « Scores restants »). */
  listTitle: string;
  /** Valeurs affichées après le nom de chaque joueur (une liste par joueur, dans l'ordre de `players`). */
  values: string[][];
  /**
   * Étiquettes des colonnes de valeurs, affichées sur une ligne d'en-tête
   * au-dessus des joueurs ; sans en-tête si absent.
   */
  headers?: string[];
  /** Retire la saisie gagnante (« Corriger »). */
  undo: () => void;
  /** Sauvegarde la partie relancée par « Rejouer », les joueurs dans l'ordre `players`. */
  saveReplay: (players: string[]) => void;
}

/**
 * Écran de victoire du Cricket, en surimpression de l'écran de partie : nom du
 * gagnant, scores finaux et trois choix.
 *
 * - « Corriger » retire la marque gagnante et referme l'écran : la partie
 *   reprend (l'écran de partie ne prévient pas de nouveau après une correction)
 *   et l'écran est de nouveau maintenu allumé. Comme sur l'écran de partie, la
 *   case clignote, l'appareil vibre et la marque peut être rétablie
 *   (« Rétablir » de l'écran de partie, qui rouvre alors cet écran).
 * - « Rejouer » repart des mêmes joueurs avec un journal vide, sur les mêmes
 *   numéros que la partie terminée (nouveau tirage si ses numéros étaient
 *   aléatoires, voir {@link nextNumbers}) et dans la même variante (Standard
 *   ou Cut Throat, évolution V1.5). Si la case
 *   « Ordre aléatoire » de la préparation est cochée, l'ordre est d'abord tiré
 *   au sort : le panneau affiche « Tirage au sort… » et la liste des joueurs
 *   qui se mélange (voir {@link animateDraw}), puis l'ordre est annoncé en
 *   grand ({@link revealOrder}).
 * - « Nouvelle partie » efface la sauvegarde et ouvre la préparation.
 *
 * La sauvegarde de la partie gagnée est conservée tant que cet écran est
 * affiché : la reprise rouvre la partie, donc cet écran. Le verrou d'écran est
 * relâché dès l'affichage (la partie est finie, l'écran peut s'éteindre) ;
 * « Rejouer » le reprend en réaffichant l'écran de partie.
 *
 * Des confettis saluent une victoire qui vient d'être obtenue (`live`), pas
 * la réouverture d'une partie déjà gagnée.
 */
export function showVictory(
  state: GameState,
  { screen, players, numbers, variant, undo }: VictoryContext,
  live = false,
): void {
  if (state.winner === null) return;
  showPanel(
    {
      screen,
      players,
      winner: state.winner,
      listTitle: fr.finalScores,
      values: state.players.map((p) => [String(p.score)]),
      undo,
      saveReplay: (next) => saveGame({ players: next, log: [], numbers: nextNumbers(numbers), variant }),
    },
    live,
  );
}

/**
 * Écran de victoire d'une partie X01 (301, 501…) : même fenêtre que celle du
 * Cricket ({@link showVictory}), avec pour chaque joueur son score restant et
 * sa moyenne par volée ({@link formatAverage}), sous un en-tête de colonnes
 * « Reste » / « Moy. ».
 *
 * - « Corriger » retire la saisie gagnante (volée ou fléchette) sans reposer
 *   « Fini sur un double ? » ; elle peut être rétablie depuis l'écran de
 *   partie (« Rétablir » rouvre alors cet écran).
 * - « Rejouer » relance avec les mêmes joueurs et les mêmes réglages (départ,
 *   entrée et sortie double), dans le même ordre ou, avec « Ordre
 *   aléatoire », dans un ordre tiré au sort comme au Cricket.
 * - « Nouvelle partie », verrou d'écran, sauvegarde et confettis : comme au
 *   Cricket.
 */
export function showX01Victory(
  state: X01State,
  { screen, players, settings, undo }: X01VictoryContext,
  live = false,
): void {
  if (state.winner === null) return;
  showPanel(
    {
      screen,
      players,
      winner: state.winner,
      listTitle: fr.finalScoresX01,
      values: state.players.map((p) => [String(p.remaining), formatAverage(p)]),
      headers: [fr.remainingShort, fr.averageShort],
      undo,
      saveReplay: (next) => saveX01Game({ players: next, settings, log: [] }),
    },
    live,
  );
}

/**
 * Affiche la fenêtre de victoire commune aux jeux (titre, gagnant, liste des
 * joueurs, Corriger / Rejouer / Nouvelle partie, confettis si `live`) et
 * relâche le verrou d'écran. Sans effet si une fenêtre de victoire est déjà
 * affichée sur l'écran.
 *
 * Retour (Android) revient à l'accueil en gardant la partie gagnée, y compris
 * pendant le tirage au sort de « Rejouer », qui ne lance alors rien.
 */
function showPanel(
  { screen, players, winner, listTitle, values, headers, undo, saveReplay }: VictoryPanel,
  live: boolean,
): void {
  if (screen.querySelector('#victory')) return;
  releaseScreen();

  const overlay = document.createElement('div');
  overlay.id = 'victory';
  overlay.className = 'victory';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'victory-title');

  const panel = document.createElement('div');
  panel.className = `victory-panel count-${players.length}`;

  const title = document.createElement('h2');
  title.id = 'victory-title';
  title.textContent = fr.victory;
  const winnerName = document.createElement('p');
  winnerName.className = 'winner-name';
  winnerName.textContent = players[winner];

  const scoresTitle = document.createElement('h3');
  scoresTitle.textContent = listTitle;
  const scores = document.createElement('ul');
  scores.className = 'final-scores';
  if (headers) {
    // Même structure que les lignes des joueurs (nom vide), pour aligner les étiquettes sur les colonnes.
    const head = document.createElement('li');
    head.className = 'final-score-head';
    for (const label of ['', ...headers]) {
      const cell = document.createElement('span');
      cell.textContent = label;
      head.append(cell);
    }
    scores.append(head);
  }
  players.forEach((playerName, player) => {
    const item = document.createElement('li');
    item.className = player === winner ? 'final-score winner' : 'final-score';
    const name = document.createElement('span');
    name.textContent = playerName;
    item.append(name);
    for (const value of values[player]) {
      const cell = document.createElement('span');
      cell.textContent = value;
      item.append(cell);
    }
    scores.append(item);
  });

  const actions = document.createElement('div');
  actions.className = 'actions';
  const correct = actionButton(fr.correct, 'victory-undo', 'button', () => {
    overlay.remove();
    removeBack();
    undo();
    void keepScreenOn();
  });
  correct.prepend(icon('undo'));
  actions.append(
    correct,
    actionButton(fr.replay, 'replay', 'button replay', () => void replay(panel, players, saveReplay)),
    actionButton(fr.newGame, 'new-game', 'button', () => {
      releaseScreen();
      clearGame();
      navigate('setup');
    }),
  );

  panel.append(title, winnerName, scoresTitle, scores, actions);
  overlay.append(panel);
  screen.append(overlay);
  const removeBack = onBack(() => {
    releaseScreen();
    navigate('home');
  });
  if (live) launchConfetti(overlay);
}

/**
 * Numéros de la partie relancée par « Rejouer » : les mêmes cases en Classique
 * et en Au choix ; en Aléatoire, un nouveau tirage avec la même règle pour le
 * Bull (inclus ou non) que la partie terminée.
 */
export function nextNumbers(numbers: GameNumbers, random: () => number = Math.random): GameNumbers {
  if (numbers.mode !== 'random') return numbers;
  return { ...numbers, targets: drawTargets(numbers.includeBull, random) };
}

/**
 * « Rejouer » : nouvelle partie avec les mêmes joueurs, dans le même ordre ou,
 * avec l'ordre aléatoire (et au moins 2 joueurs), dans un ordre tiré au sort
 * après l'animation, montrée en même temps sur l'écran relié ; elle est sauvegardée par `saveReplay` puis affichée.
 * Rien n'est lancé si l'écran est quitté pendant le tirage.
 */
async function replay(
  panel: HTMLElement,
  players: string[],
  saveReplay: (players: string[]) => void,
): Promise<void> {
  let next = players;
  if (loadRandomOrder() && players.length > 1) {
    const title = document.createElement('h2');
    title.textContent = fr.drawing;
    const list = drawList(players);
    panel.replaceChildren(title, list);
    const order = drawOrder(players.length);
    const names = normalizeNames(players);
    publishDraw({ players: names, order, phase: 'shuffle' });
    await animateDraw(list, order);
    if (!list.isConnected) return;
    publishDraw({ players: names, order, phase: 'reveal' });
    next = order.map((i) => players[i]);
    if (!(await revealOrder(panel.parentElement ?? panel, next))) return;
  }
  releaseScreen();
  saveReplay(next);
  navigate('game');
}

function actionButton(
  label: string,
  id: string,
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}
