import { BULL_STEP, computeClock, lastStep, segmentOf } from '../clock/engine';
import type { ClockState } from '../clock/types';
import { fr } from '../i18n/fr';
import type { SavedClock } from '../storage';
import { svgElement } from '../ui/board';
import { NOON_MS, strikeNoon } from '../ui/clock-finale';
import { animate } from '../ui/effects';
import { fitText } from '../ui/fit';
import { PLAYER_COLORS } from '../ui/player-colors';
import { element } from './dom';
import { sectorBand, targetSvg } from './target';

/** Rayons, dans la cible, entre lesquels s'allume le numéro visé, et rayon de la bulle allumée. */
const SECTOR: readonly [number, number] = [16, 171];
const BULL_RADIUS = 30;

export function clockState(game: SavedClock): ClockState {
  return computeClock(game.players.length, game.settings, game.log);
}

/**
 * Tour de l'horloge en cours : cible à gauche, joueurs à droite. Le numéro visé
 * par chacun est allumé à sa couleur, partagé dans sa longueur entre ceux qui
 * visent le même, et cerné de blanc pour le joueur actif. Partie gagnée : seule
 * la dernière étape reste allumée, à la couleur du gagnant.
 */
export function clockBody(game: SavedClock, state: ClockState): HTMLElement {
  const { players, winner, current } = state;
  const last = lastStep(game.settings);
  const board = targetSvg({ thrown: [], aim: [], color: '' });
  const lit = svgElement('g', {});
  const aimed = new Map<number, number[]>();
  if (winner === null) players.forEach(({ target }, player) => aimed.set(target, [...(aimed.get(target) ?? []), player]));
  else aimed.set(last, [winner]);
  for (const [step, who] of aimed) {
    const [inner, outer] = step === BULL_STEP ? [0, BULL_RADIUS] : SECTOR;
    const size = (outer - inner) / who.length;
    who.forEach((player, i) => {
      const zone = svgElement('path', {
        d: sectorBand(segmentOf(step), [inner + i * size, inner + (i + 1) * size]),
        'fill-rule': 'evenodd',
        fill: PLAYER_COLORS[player],
        class: player === current ? 'tv-clock-zone current' : 'tv-clock-zone',
      });
      // Le contour blanc du joueur actif passe devant ses voisins.
      if (player === current) lit.append(zone);
      else lit.prepend(zone);
    });
  }
  board.querySelector('.tv-target-board')!.after(lit);
  for (const label of board.querySelectorAll('.tv-target-number')) {
    label.classList.toggle('on', [...aimed.keys()].some((step) => String(step) === label.textContent));
  }

  const list = element('div', `tv-players count-${players.length}`);
  players.forEach(({ target }, player) => {
    const active = player === current;
    const row = element('div', active ? 'tv-player current' : 'tv-player');
    row.dataset.player = String(player);
    row.style.setProperty('--color', PLAYER_COLORS[player]);
    const bar = element('div', 'tv-clock-bar', element('div', ''));
    bar.style.setProperty('--done', String(Math.min(target - 1, last) / last));
    const darts = [0, 1, 2].map((i) => {
      const dart = state.darts[i];
      return element('i', !dart ? '' : dart.segment === 0 ? 'missed' : 'touched');
    });
    const text = player === winner ? '✓' : fr.clockTarget(target);
    row.append(
      element(
        'div',
        'tv-who',
        element('div', 'tv-name', game.players[player]),
        element('div', 'tv-info tv-clock-info', ...(active ? [element('div', 'tv-clock-darts', ...darts)] : []), bar),
      ),
      element('div', text.length > 3 ? 'tv-score long' : 'tv-score', text),
    );
    list.append(row);
  });
  return element('div', 'tv-x01 tv-clock', list, element('div', 'tv-side', board));
}

/** Le numéro qui vient d'être touché, celui du joueur actif de `body`, clignote. */
export function blinkZone(body: HTMLElement): void {
  const zone = body.querySelector('.tv-clock-zone.current');
  if (zone) animate(zone, [1, 0.25, 1, 0.25, 1].map((opacity) => ({ opacity })), 700, { easing: 'linear' });
}

/**
 * Victoire : « Midi pile » sonne sur la cible de `body`, et le nom du gagnant
 * tombe au premier coup, devant la liste des joueurs. `onEnd` est appelée à la
 * fin ; renvoie l'arrêt immédiat, sans cet appel, qui retire tout.
 */
export function playNoon(body: HTMLElement, name: string, color: string, onEnd: () => void): () => void {
  const { strike, stop } = strikeNoon(body.querySelector<SVGSVGElement>('.tv-target')!, SECTOR[1], color, 46);
  const title = element('div', 'tv-clock-won', element('div', 'tv-fit', fr.clockWon(name)));
  title.style.color = color;
  body.append(title);
  const text = title.firstElementChild as HTMLElement;
  fitText(text, parseFloat(getComputedStyle(text).fontSize) || 72, 28);
  const drop = [
    { transform: 'scale(2.4)', opacity: 0 },
    { transform: 'scale(0.94)', opacity: 1, offset: 0.7 },
    { transform: 'none', opacity: 1 },
  ];
  const fall = animate(title, drop, 420, { delay: strike, fill: 'backwards' });
  const dim = animate(body.querySelector('.tv-players')!, [{ opacity: 1 }, { opacity: 0.08 }], 300, { delay: strike, fill: 'forwards' });
  const end = (): void => {
    clearTimeout(timer);
    fall?.cancel();
    dim?.cancel();
    stop();
    title.remove();
  };
  const timer = setTimeout(() => {
    end();
    onEnd();
  }, NOON_MS);
  return end;
}
