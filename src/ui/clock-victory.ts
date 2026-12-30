import { lastStep, segmentOf } from '../clock/engine';
import type { ClockSettings, ClockState } from '../clock/types';
import { fr } from '../i18n/fr';
import { vibrate } from '../platform';
import { saveClockGame } from '../storage';
import { boardPreview } from './board';
import { strikeNoon } from './clock-finale';
import { animate } from './effects';
import { clockHighlights } from './highlights';
import { PLAYER_COLORS } from './player-colors';
import { reorder, showPanel } from './victory';

/** Rayon des secteurs de l'aperçu de la cible (src/ui/board.ts). */
const BOARD_RADIUS = 122;

/** Ce que l'écran de partie fournit à l'écran de victoire. */
export interface ClockVictoryContext {
  screen: HTMLElement;
  /** Noms des joueurs, dans l'ordre de jeu. */
  players: string[];
  settings: ClockSettings;
  /** Retire la dernière saisie, comme « Corriger ». */
  undo: () => void;
}

/**
 * Écran de victoire du Tour de l'horloge : la fenêtre commune, avec le numéro
 * où chacun s'est arrêté et, en haut, la cible sur laquelle sonne « Midi pile »
 * ({@link strikeNoon}) à la place des confettis des autres jeux. « Rejouer »
 * garde les réglages et les handicaps.
 */
export function showClockVictory(
  state: ClockState,
  { screen, players, settings, undo }: ClockVictoryContext,
  live: boolean,
): void {
  const { winner } = state;
  if (winner === null) return;
  const board = boardPreview([segmentOf(lastStep(settings))]);
  board.classList.add('clock-noon');
  board.style.setProperty('--color', PLAYER_COLORS[winner]);
  showPanel(
    {
      screen,
      players,
      winner,
      listTitle: fr.clockReached,
      values: state.players.map(({ target }, player) => [player === winner ? '✓' : fr.clockTarget(target)]),
      highlights: clockHighlights(players, state),
      undo,
      saveReplay: (next, _, order) =>
        saveClockGame({ players: next, settings: { ...settings, starts: reorder(settings.starts, order) }, log: [] }),
      scene: {
        el: board,
        play() {
          const { strike } = strikeNoon(board, BOARD_RADIUS, PLAYER_COLORS[winner], live ? 22 : 0);
          // Partie reprise déjà gagnée : l'horloge est arrêtée sur midi, sans rien rejouer.
          if (!live) return board.getAnimations?.({ subtree: true }).forEach((animation) => animation.finish());
          if (!strike) return;
          for (const el of board.parentElement!.querySelectorAll('h2, .winner-name')) {
            animate(
              el,
              [
                { transform: 'scale(2.4)', opacity: 0 },
                { transform: 'scale(0.94)', opacity: 1, offset: 0.7 },
                { transform: 'none', opacity: 1 },
              ],
              420,
              { delay: strike, fill: 'backwards' },
            );
          }
          setTimeout(() => board.isConnected && vibrate(200), strike);
        },
      },
    },
    live,
  );
}

