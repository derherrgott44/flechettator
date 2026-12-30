import { drawTargets, type GameNumbers } from '../cricket/numbers';
import type { GameState } from '../cricket/types';
import { fr } from '../i18n/fr';
import { ranking } from '../killer/engine';
import type { KillerState } from '../killer/types';
import { isNoelOn } from '../noel';
import { keepScreenOn, releaseScreen } from '../platform';
import { clearGame, loadRandomOrder, saveGame, saveKillerGame, saveX01Game } from '../storage';
import { publishDraw } from '../tv/publish';
import type { X01State } from '../x01/types';
import { onBack } from './back';
import { launchConfetti } from './confetti';
import { drawOrder, drawPlayers } from './draw';
import type { VictoryContext } from './game';
import { icon } from './icons';
import type { KillerVictoryContext } from './killer-game';
import { announceNumbers } from './killer-numbers';
import { fullDecor, hat, panelDecor } from './noel-decor';
import { normalizeNames } from './players';
import { fitText } from './fit';
import { type Highlight, killerHighlights, x01Highlights } from './highlights';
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
  /** Titre de la liste des joueurs (« Scores finaux », « Scores restants », « Classement »). */
  listTitle: string;
  /** Valeurs affichées après le nom de chaque joueur (une liste par joueur, dans l'ordre de `players`). */
  values: string[][];
  /** Indices des joueurs dans l'ordre des lignes ; celui de `players` si absent. */
  order?: number[];
  /**
   * Étiquettes des colonnes de valeurs, affichées sur une ligne d'en-tête
   * au-dessus des joueurs ; sans en-tête si absent.
   */
  headers?: string[];
  /** Temps forts de la partie, sous la liste ; rien si absent ou vide. */
  highlights?: Highlight[];
  /** Dessin en haut de la fenêtre et sa mise en scène, à la place des confettis. */
  scene?: { el: Element; play: () => void };
  /** Retire la saisie gagnante (« Corriger »). */
  undo: () => void;
  /**
   * Sauvegarde la partie relancée par « Rejouer », les joueurs dans l'ordre
   * `players` ; `order[k]` : indice, dans la partie terminée, de celui qui joue
   * en position k. Un jeu qui a d'abord quelque chose à annoncer l'affiche dans
   * `container` (la fenêtre de victoire) et rend une promesse : `false` si
   * l'écran a été quitté entre-temps, sans rien sauvegarder.
   */
  saveReplay: (players: string[], container: HTMLElement, order: readonly number[]) => void | Promise<boolean>;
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
 *   ou Cut Throat, évolution V1.5), chacun gardant son handicap. Si la case
 *   « Ordre aléatoire » de la préparation est cochée, l'ordre est d'abord tiré
 *   au sort en plein écran ({@link drawPlayers}).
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
  { screen, players, numbers, variant, closes, undo }: VictoryContext,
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
      saveReplay: (next, _, order) =>
        saveGame({ players: next, log: [], numbers: nextNumbers(numbers), variant, closes: reorder(closes, order) }),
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
 *   entrée et sortie double, handicaps), dans le même ordre ou, avec « Ordre
 *   aléatoire », dans un ordre tiré au sort comme au Cricket.
 * - « Nouvelle partie », verrou d'écran, sauvegarde et confettis : comme au
 *   Cricket.
 */
export function showX01Victory(
  state: X01State,
  { screen, players, log, settings, undo }: X01VictoryContext,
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
      highlights: x01Highlights({ players, settings, log: [...log] }),
      undo,
      saveReplay: (next, _, order) =>
        saveX01Game({ players: next, settings: { ...settings, starts: reorder(settings.starts, order) }, log: [] }),
    },
    live,
  );
}

/**
 * Écran de victoire d'une partie de Killer : même fenêtre que celle du Cricket
 * ({@link showVictory}), avec le classement ({@link ranking}) : le gagnant,
 * puis les autres du dernier au premier éliminé, chacun avec sa place.
 *
 * - « Corriger » rend ses vies au dernier éliminé et rouvre la partie.
 * - « Rejouer » garde les joueurs et les réglages, et tire de nouveaux numéros,
 *   annoncés comme à la préparation ({@link announceNumbers}), après l'ordre
 *   s'il est tiré au sort. La partie gagnée n'est remplacée qu'à la fin de
 *   l'annonce.
 * - « Nouvelle partie », verrou d'écran, sauvegarde et confettis : comme au
 *   Cricket.
 */
export function showKillerVictory(
  state: KillerState,
  { screen, players, log, settings, undo }: KillerVictoryContext,
  live = false,
): void {
  if (state.winner === null) return;
  const order = ranking(state);
  showPanel(
    {
      screen,
      players,
      winner: state.winner,
      listTitle: fr.ranking,
      values: players.map((_, player) => [fr.rank(order.indexOf(player) + 1)]),
      order,
      highlights: killerHighlights({
        players,
        numbers: state.players.map((p) => p.number),
        settings,
        log: [...log],
      }),
      undo,
      saveReplay: async (next, container, replayOrder) => {
        const startLives = reorder(settings.startLives, replayOrder);
        const replayed = startLives ? { ...settings, startLives } : settings;
        const numbers = await announceNumbers(container, normalizeNames(next), replayed);
        if (numbers === null) return false;
        saveKillerGame({ players: next, numbers, settings: replayed, log: [] });
        return true;
      },
    },
    live,
  );
}

/**
 * Affiche la fenêtre de victoire commune aux jeux (titre, gagnant, liste des
 * joueurs, temps forts, Corriger / Rejouer / Nouvelle partie, confettis si `live`) et
 * relâche le verrou d'écran. Sans effet si une fenêtre de victoire est déjà
 * affichée sur l'écran. Avec le thème de Noël : ciel de nuit, guirlande et neige
 * autour de la fenêtre, coiffée d'un bonnet.
 *
 * Retour (Android) revient à l'accueil en gardant la partie gagnée, y compris
 * pendant les tirages au sort de « Rejouer », qui ne lance alors rien.
 */
export function showPanel(
  { screen, players, winner, listTitle, values, order, headers, highlights = [], scene, undo, saveReplay }: VictoryPanel,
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
  for (const player of order ?? players.keys()) {
    const item = document.createElement('li');
    item.className = player === winner ? 'final-score winner' : 'final-score';
    const name = document.createElement('span');
    name.textContent = players[player];
    item.append(name);
    for (const value of values[player]) {
      const cell = document.createElement('span');
      cell.textContent = value;
      item.append(cell);
    }
    scores.append(item);
  }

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

  const summary = document.createElement('ul');
  summary.className = 'highlights';
  for (const { label, who, value } of highlights) {
    const item = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = label;
    // Séparés : un nom trop long est raccourci, jamais la valeur.
    const player = document.createElement('strong');
    player.className = 'highlight-who';
    player.textContent = who;
    const count = document.createElement('strong');
    count.textContent = value;
    item.append(name, player, count);
    summary.append(item);
  }

  if (scene) panel.append(scene.el);
  panel.append(title, winnerName, scoresTitle, scores, ...(highlights.length > 0 ? [summary] : []), actions);
  if (isNoelOn()) {
    overlay.append(fullDecor());
    // Reste en place pendant le tirage au sort de « Rejouer », qui remplace le contenu.
    panel.prepend(panelDecor(hat()));
  }
  overlay.append(panel);
  screen.append(overlay);
  // Un nom long reste sur sa ligne, en plus petit : la fenêtre garde sa hauteur.
  for (const el of [winnerName, ...summary.querySelectorAll<HTMLElement>('.highlight-who')]) {
    fitText(el, parseFloat(getComputedStyle(el).fontSize));
  }
  const removeBack = onBack(() => {
    releaseScreen();
    navigate('home');
  });
  if (scene) scene.play();
  else if (live) launchConfetti(overlay);
}

/** Handicaps remis dans l'ordre de la partie relancée : chacun garde le sien. */
export function reorder(values: readonly number[] | undefined, order: readonly number[]): number[] | undefined {
  return values && order.map((i) => values[i]);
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
 * Rien n'est lancé si l'écran est quitté pendant un tirage ou une annonce.
 *
 * La fenêtre est inerte dès le départ : un second toucher ne relance rien. Les
 * annonces vont dans son parent, pour rester touchables.
 */
async function replay(
  panel: HTMLElement,
  players: string[],
  saveReplay: VictoryPanel['saveReplay'],
): Promise<void> {
  if (panel.hasAttribute('inert')) return;
  panel.setAttribute('inert', '');
  const container = panel.parentElement ?? panel;
  let order = [...players.keys()];
  if (loadRandomOrder() && players.length > 1) {
    order = drawOrder(players.length);
    const names = normalizeNames(players);
    publishDraw({ players: names, order, phase: 'shuffle' });
    const shown = await drawPlayers(container, names, order, () => publishDraw({ players: names, order, phase: 'reveal' }));
    if (!shown) return;
  }
  // Attendre seulement s'il y a une annonce : sinon la partie s'ouvre dès le toucher.
  const saved = saveReplay(order.map((i) => players[i]), container, order);
  if (saved && !(await saved)) return;
  releaseScreen();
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
