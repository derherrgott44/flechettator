import type { Variant } from '../cricket/types';
import { fr } from '../i18n/fr';
import type { ClockSettings } from '../clock/types';
import type { KillerSettings } from '../killer/types';
import type { X01Settings } from '../x01/types';
import { point, svgElement } from './board';
import { markDrawing } from './cricket-effects';
import { openDialog } from './dialog';
import { heart } from './icons';
import { PLAYER_COLORS } from './player-colors';

/** Jeu dont on montre les règles, avec les réglages qui les changent. */
export type RulesGame =
  | { game: 'x01'; settings: X01Settings }
  | { game: 'cricket'; variant: Variant; solo: boolean; handicap: boolean }
  | { game: 'killer'; settings: KillerSettings }
  | { game: 'clock'; settings: ClockSettings };

/** Règle : son dessin (décoratif) et sa phrase. */
type Rule = [drawing: (Node | string)[], text: string];

interface Rules {
  title: string;
  goal: string;
  rules: Rule[];
}

/**
 * Bouton rond « ? » qui ouvre les règles du jeu : un dessin et une phrase par
 * règle. `current` est lue à chaque ouverture ; les règles suivent les réglages.
 */
export function rulesButton(current: () => RulesGame): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.id = 'rules';
  el.className = 'button rules-button';
  el.textContent = '?';
  el.setAttribute('aria-label', fr.rules);
  el.addEventListener('click', () => openRules(current()));
  return el;
}

function openRules(game: RulesGame): void {
  const { title, goal, rules } = rulesOf(game);
  const content = document.createElement('div');
  content.className = 'rules';
  const aim = document.createElement('p');
  aim.className = 'rules-goal';
  aim.textContent = goal;
  const list = document.createElement('ul');
  for (const [drawing, text] of rules) {
    const item = document.createElement('li');
    const box = document.createElement('div');
    box.className = 'rule-drawing';
    box.setAttribute('aria-hidden', 'true');
    box.append(...drawing);
    const sentence = document.createElement('span');
    sentence.textContent = text;
    item.append(box, sentence);
    list.append(item);
  }
  content.append(aim, list);
  const close = openDialog({
    title,
    content,
    actions: [{ label: fr.understood, kind: 'primary', id: 'close-rules', onSelect: () => close() }],
  });
  // Écran trop bas : le bouton, qui reçoit le focus, aurait fait défiler les règles.
  content.closest('.dialog')!.scrollTop = 0;
}

function rulesOf(game: RulesGame): Rules {
  if (game.game === 'x01') return x01Rules(game.settings);
  if (game.game === 'clock') return clockRules(game.settings);
  return game.game === 'killer' ? killerRules(game.settings) : cricketRules(game.variant, game.solo, game.handicap);
}

function x01Rules({ start, doubleIn, doubleOut }: X01Settings): Rules {
  const t = fr.x01Rules;
  return {
    title: fr.gameX01,
    goal: t.goal,
    rules: [
      ...(doubleIn ? [[[doubleRing()], t.doubleIn] as Rule] : []),
      [[mark('rule-old', String(start)), String(Math.max(start - 60, 0))], t.turn],
      ...(doubleOut ? [[[doubleRing()], t.doubleOut] as Rule] : []),
      [[mark('rule-stamp', fr.bust)], doubleOut ? t.bustDoubleOut : t.bust],
      [[mark('rule-win', '0 !')], t.win],
    ],
  };
}

function cricketRules(variant: Variant, solo: boolean, handicap: boolean): Rules {
  const t = fr.cricketRules;
  // Avec un handicap, un cercle entamé : il ne se ferme pas toujours d'un coup.
  const close: Rule = handicap
    ? [[markDrawing(4, 5)!, markDrawing(5, 5)!], t.closeHandicap]
    : [[markDrawing(1)!, markDrawing(3)!], t.close];
  const all = mark('rule-win', '7 / 7');
  if (solo) return { title: fr.gameCricket, goal: t.goalSolo, rules: [close, [[all], t.winSolo]] };
  const low = variant === 'cutthroat';
  return {
    title: low ? fr.variantCutThroat : fr.gameCricket,
    goal: low ? t.goalCutThroat : t.goal,
    rules: [
      close,
      [[mark(low ? 'rule-bad' : 'rule-win', '+20')], low ? t.scoreCutThroat : t.score],
      [[mark('rule-old', '20')], t.dead],
      [[all], low ? t.winCutThroat : t.win],
    ],
  };
}

function clockRules({ fast, bull }: ClockSettings): Rules {
  const t = fr.clockRules;
  return {
    title: fr.gameClockFull,
    goal: bull ? t.goalBull : t.goal,
    rules: [
      [[mark('rule-old', '1'), '2'], t.turn],
      [[doubleRing()], fast ? t.fast : t.same],
      ...(bull ? [[[mark('rule-old', '20'), fr.bull], t.bull] as Rule] : []),
      [[mark('rule-win', bull ? `${fr.bull} !` : '20 !')], fast && !bull ? t.winFast : t.win],
    ],
  };
}

function killerRules({ lives, doublesOnly }: KillerSettings): Rules {
  const t = fr.killerRules;
  const badge = mark('rule-killer', '8');
  badge.append(mark('', fr.killerRules.sign));
  return {
    title: fr.gameKiller,
    goal: t.goal,
    rules: [
      [[badge], doublesOnly ? t.becomeDouble : t.become],
      [hearts(lives, doublesOnly ? 1 : 2, PLAYER_COLORS[1]), doublesOnly ? t.attackDouble : t.attack],
      [hearts(lives, 1, PLAYER_COLORS[0]), doublesOnly ? t.ownDouble : t.own],
      [[mark('rule-stamp', fr.knockedOut)], t.out],
    ],
  };
}

function mark(className: string, text: string): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  return el;
}

/** `lives` cœurs, dont les `lost` derniers perdus. */
function hearts(lives: number, lost: number, color: string): SVGSVGElement[] {
  return Array.from({ length: lives }, (_, i) => {
    const el = heart();
    el.style.setProperty('--color', color);
    el.classList.toggle('lost', i >= lives - lost);
    return el;
  });
}

/** Petite cible où ressortent l'anneau des doubles et le centre. */
function doubleRing(): SVGSVGElement {
  const svg = svgElement('svg', { class: 'rule-board', viewBox: '-50 -50 100 100' });
  svg.append(svgElement('circle', { r: 48, fill: '#17181c' }));
  for (let i = 0; i < 20; i++) {
    const [from, to] = [point(36, i * 18 - 9), point(36, i * 18 + 9)];
    svg.append(svgElement('path', { d: `M0 0 ${from.join(' ')}A36 36 0 0 1 ${to.join(' ')}Z`, fill: i % 2 ? '#cfc6a8' : '#3a3d44' }));
  }
  svg.append(
    svgElement('circle', { r: 40, fill: 'none', stroke: '#ffd23f', 'stroke-width': 7 }),
    svgElement('circle', { r: 6, fill: '#ffd23f' }),
  );
  return svg;
}
