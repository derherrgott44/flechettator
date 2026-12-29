import { describe, expect, it } from 'vitest';
import type { KillerEntry } from '../../src/killer/types';
import { type Highlight, killerHighlights, x01Highlights } from '../../src/ui/highlights';
import type { X01Entry } from '../../src/x01/types';

const volley = (total: number): X01Entry => ({ kind: 'volley', total });
const hit = (segment: number, multiplier: 1 | 2 | 3 = 1): KillerEntry => ({ kind: 'dart', segment, multiplier });
const END: KillerEntry = { kind: 'end' };

const lines = (facts: Highlight[]): string[][] => facts.map(({ label, who, value }) => [label, who, value]);

const x01 = (players: string[], log: X01Entry[], start = 301): string[][] =>
  lines(x01Highlights({ players, settings: { start, doubleIn: false, doubleOut: false }, log }));

const killer = (log: KillerEntry[]): string[][] =>
  lines(
    killerHighlights({
      players: ['Tom', 'Léa', 'Max'],
      numbers: [8, 15, 3],
      settings: { lives: 5, doublesOnly: false },
      log,
    }),
  );

describe('meilleure volée du 301 / 501', () => {
  it('compte la volée gagnante', () => {
    expect(x01(['Tom', 'Léa'], [volley(60), volley(100), volley(140)], 200)).toEqual([['Meilleure volée', 'Tom', '140']]);
  });

  it('volée saisie fléchette par fléchette : son total ; bust : 0', () => {
    const t20: X01Entry = { kind: 'dart', segment: 20, multiplier: 3 };
    // Tom : 120, puis bust (180 pour 81 restants).
    const log: X01Entry[] = [t20, t20, { kind: 'end' }, volley(10), volley(180)];
    expect(x01(['Tom', 'Léa'], log, 201)).toEqual([['Meilleure volée', 'Tom', '120']]);
  });

  it('égalité : deux noms, puis le nombre de joueurs ; en solo : pas de nom', () => {
    expect(x01(['Tom', 'Léa'], [volley(60), volley(60)])[0][1]).toBe('Tom et Léa');
    expect(x01(['Tom', 'Léa', 'Max'], [volley(60), volley(60), volley(60)])[0][1]).toBe('3 joueurs');
    expect(x01(['Tom'], [volley(60)])).toEqual([['Meilleure volée', '', '60']]);
  });
});

describe('temps forts du Killer', () => {
  it('sépare les vies prises aux autres de celles retirées à soi-même', () => {
    // Tom devient Killer, se retire 1 vie, en prend 3 à Léa ; Max devient Killer et se retire 2 vies.
    const log = [hit(8), hit(8), hit(15, 3), END, hit(3), hit(3, 2), END];
    expect(killer(log)).toEqual([
      ['Vies prises', 'Tom', '3'],
      ['Contre son camp', 'Max', '2'],
    ]);
  });

  it('une touche refusée ne compte pas une seconde fois la précédente', () => {
    expect(killer([hit(8), hit(15), hit(20)])).toEqual([['Vies prises', 'Tom', '1']]);
  });

  it('seules les vies restantes sont comptées', () => {
    expect(killer([hit(8), hit(15, 3), hit(15, 3)])).toEqual([['Vies prises', 'Tom', '5']]);
  });
});
