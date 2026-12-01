import type { GameState } from '../cricket/types';
import { fr } from '../i18n/fr';
import { keepScreenOn, releaseScreen } from '../platform';
import { clearGame, saveGame } from '../storage';
import { launchConfetti } from './confetti';
import type { VictoryContext } from './game';
import { icon } from './icons';
import { navigate } from './router';

/**
 * Écran de victoire, en surimpression de l'écran de partie : nom du gagnant,
 * scores finaux et trois choix.
 *
 * - « Corriger » retire la marque gagnante et referme l'écran : la partie
 *   reprend (l'écran de partie ne prévient pas de nouveau après une correction)
 *   et l'écran est de nouveau maintenu allumé. Comme sur l'écran de partie, la
 *   case clignote, l'appareil vibre et la marque peut être rétablie
 *   (« Rétablir » de l'écran de partie, qui rouvre alors cet écran).
 * - « Rejouer » repart des mêmes joueurs avec un journal vide.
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
  { screen, players, undo }: VictoryContext,
  live = false,
): void {
  if (state.winner === null || screen.querySelector('#victory')) return;
  releaseScreen();

  const overlay = document.createElement('div');
  overlay.id = 'victory';
  overlay.className = 'victory';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', 'victory-title');

  const panel = document.createElement('div');
  panel.className = 'victory-panel';

  const title = document.createElement('h2');
  title.id = 'victory-title';
  title.textContent = fr.victory;
  const winner = document.createElement('p');
  winner.className = 'winner-name';
  winner.textContent = players[state.winner];

  const scoresTitle = document.createElement('h3');
  scoresTitle.textContent = fr.finalScores;
  const scores = document.createElement('ul');
  scores.className = 'final-scores';
  state.players.forEach((p, player) => {
    const item = document.createElement('li');
    item.className = player === state.winner ? 'final-score winner' : 'final-score';
    const name = document.createElement('span');
    name.textContent = players[player];
    const score = document.createElement('span');
    score.textContent = String(p.score);
    item.append(name, score);
    scores.append(item);
  });

  const actions = document.createElement('div');
  actions.className = 'actions';
  const correct = actionButton(fr.correct, 'victory-undo', 'button', () => {
    overlay.remove();
    undo();
    void keepScreenOn();
  });
  correct.prepend(icon('undo'));
  actions.append(
    correct,
    actionButton(fr.replay, 'replay', 'button replay', () => {
      releaseScreen();
      saveGame({ players, log: [] });
      navigate('game');
    }),
    actionButton(fr.newGame, 'new-game', 'button', () => {
      releaseScreen();
      clearGame();
      navigate('setup');
    }),
  );

  panel.append(title, winner, scoresTitle, scores, actions);
  overlay.append(panel);
  screen.append(overlay);
  if (live) launchConfetti(overlay);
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
