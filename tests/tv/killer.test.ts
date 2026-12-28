import { describe, expect, it } from 'vitest';
import { computeKiller } from '../../src/killer/engine';
import type { KillerEntry, KillerSettings } from '../../src/killer/types';
import { killerBody } from '../../src/tv/killer';
import type { Dart } from '../../src/x01/types';

const NAMES = ['Léa', 'Tom', 'Zoé'];
const NUMBERS = [8, 15, 3];
const ALL: KillerSettings = { lives: 5, doublesOnly: false };
const END: KillerEntry = { kind: 'end' };

function hit(segment: number, multiplier: Dart['multiplier'] = 1): Dart {
  return { kind: 'dart', segment, multiplier };
}

function body(log: KillerEntry[], settings = ALL): HTMLElement {
  return killerBody(NAMES, computeKiller(NUMBERS, settings, log), settings);
}

function card(el: HTMLElement, player: number): HTMLElement {
  return el.querySelector<HTMLElement>(`.tv-card[data-player="${player}"]`)!;
}

/** Partie `selector` d'une carte. */
function part(el: HTMLElement, player: number, selector: string): HTMLElement {
  return card(el, player).querySelector<HTMLElement>(selector)!;
}

/** Fléchettes restantes affichées du joueur. */
function dartsLeft(el: HTMLElement, player: number): number {
  return part(el, player, '.tv-card-darts').querySelectorAll('.tv-card-dart:not(.thrown)').length;
}

describe('cartes du Killer', () => {
  it('couleur, numéro, nom et vies de chaque joueur', () => {
    const el = body([]);
    expect(el.className).toBe('tv-killer count-3');
    const cards = [...el.children] as HTMLElement[];
    expect(cards.map((c) => c.dataset.player)).toEqual(['0', '1', '2']);
    expect(cards.map((c) => c.style.getPropertyValue('--color'))).toEqual(['#ff5a68', '#4da3ff', '#ffb52e']);
    expect(cards.map((c) => c.querySelector('.tv-card-number')!.textContent)).toEqual(['8', '15', '3']);
    expect(cards.map((c) => c.querySelector('.tv-name')!.textContent)).toEqual(NAMES);
  });

  it.each([3, 5] as const)('%i vies : autant de cœurs, les vies perdues marquées', (lives) => {
    const el = body([hit(8), hit(15, 2)], { lives, doublesOnly: false });
    const hearts = [...card(el, 1).querySelectorAll('.tv-heart')];
    expect(hearts).toHaveLength(lives);
    expect(hearts.map((h) => h.classList.contains('lost'))).toEqual(hearts.map((_, i) => i >= lives - 2));
  });

  it('joueur actif : seul mis en avant, avec ses fléchettes restantes', () => {
    for (const [log, player, left] of [
      [[], 0, 3],
      [[hit(8)], 0, 2],
      [[hit(8), hit(15)], 0, 1],
      [[hit(8), END], 1, 3],
    ] as [KillerEntry[], number, number][]) {
      const el = body(log);
      expect([...el.querySelectorAll('.current')]).toEqual([card(el, player)]);
      expect(dartsLeft(el, player)).toBe(left);
      const hidden = NAMES.map((_, i) => part(el, i, '.tv-card-darts').hidden);
      expect(hidden).toEqual(NAMES.map((_, i) => i !== player));
    }
  });

  it('plusieurs Killers : étiquette sur chacun, et sur eux seuls', () => {
    const el = body([hit(8), END, hit(15)]);
    expect(NAMES.map((_, i) => card(el, i).classList.contains('killer'))).toEqual([true, true, false]);
    expect(NAMES.map((_, i) => part(el, i, '.tv-card-sign').hidden)).toEqual([false, false, true]);
  });

  it('K.O. : tampon à la place des cœurs, sans étiquette Killer', () => {
    // Tom devient Killer, puis Léa l'élimine.
    const el = body([hit(8), END, hit(15), END, END, hit(15, 3), hit(15, 3)]);
    expect(card(el, 1).classList.contains('out')).toBe(true);
    expect(part(el, 1, '.tv-ko').hidden).toBe(false);
    expect(part(el, 1, '.tv-ko').textContent).toBe('K.O.');
    expect(part(el, 1, '.tv-hearts').hidden).toBe(true);
    expect(part(el, 1, '.tv-card-sign').hidden).toBe(true);
    expect(part(el, 0, '.tv-ko').hidden).toBe(true);
  });

  it('même structure de carte dans tous les états', () => {
    /** Éléments d'une carte et leur première classe, sans ce qui dépend de l'état. */
    const structure = (el: Element): unknown => [el.nodeName, el.classList[0], [...el.children].map(structure)];
    const log = [hit(8), hit(15, 3), hit(15, 2), hit(3), END];
    const expected = structure(card(body([]), 0));
    for (let count = 0; count <= log.length; count++) {
      const el = body(log.slice(0, count));
      for (const c of el.children) expect(structure(c)).toEqual(expected);
    }
  });

  it('un nom contenant du HTML est affiché tel quel', () => {
    const el = killerBody(['<b>x</b>', 'Tom', 'Zoé'], computeKiller(NUMBERS, ALL, []), ALL);
    expect(part(el, 0, '.tv-name').textContent).toBe('<b>x</b>');
    expect(el.querySelector('b')).toBeNull();
  });
});
