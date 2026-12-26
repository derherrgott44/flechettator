import { describe, expect, it } from 'vitest';
import { dartLabel, dartValue, isDouble } from '../../src/x01/engine';
import { finishLabel, MAX_FINISHES, suggestFinishes } from '../../src/x01/finish';

/** Libellés des finishes proposés, le meilleur en premier. */
function labels(remaining: number, dartsLeft: number, doubleOut: boolean): string[] {
  return suggestFinishes(remaining, dartsLeft, doubleOut).map(finishLabel);
}

describe('suggestFinishes', () => {
  it('exemple du cahier', () => {
    expect(labels(81, 3, true)).toEqual(['T19 D12', 'T15 D18', 'T17 D15']);
    expect(labels(62, 2, true)).toEqual(['T10 D16', 'T14 D10', 'T18 D4']);
    expect(labels(32, 1, true)).toEqual(['D16']);
    expect(labels(52, 1, true)).toEqual([]);
  });

  it('classiques', () => {
    expect(labels(170, 3, true)).toEqual(['T20 T20 Bull']);
    expect(labels(100, 3, true)).toEqual(['T20 D20', 'T20 8 D16', 'T20 4 D18']);
    expect(labels(50, 3, true)).toEqual(['10 D20', '18 D16', '14 D18']);
    expect(labels(50, 1, true)).toEqual(['Bull']);
  });

  it('scores sans finish en sortie double', () => {
    const none = Array.from({ length: 170 }, (_, i) => i + 1).filter((n) => labels(n, 3, true).length === 0);
    expect(none).toEqual([1, 159, 162, 163, 165, 166, 168, 169]);
  });

  it.each([[7, '3 D2'], [61, '25 D18'], [82, 'Bull D16'], [121, 'T20 T11 D14'], [124, 'T20 T14 D11'],
    [126, 'T19 T19 D6'], [130, 'T20 T20 D5'], [132, 'Bull T14 D20'], [134, 'T20 T14 D16'], [135, 'Bull T15 D20'],
    [142, 'T20 T14 D20'], [145, 'T20 T15 D20'], [148, 'T20 T16 D20']])('premier choix imposé pour %i', (n, first) => {
    expect(labels(n, 3, true)[0]).toBe(first);
  });

  it('pas de choix imposé sans assez de fléchettes', () => {
    expect(labels(121, 2, true)).toEqual([]);
    expect(labels(7, 1, true)).toEqual([]);
  });

  it('sortie simple', () => {
    expect(labels(1, 1, false)).toEqual(['1']);
    expect(labels(20, 3, false)[0]).toBe('20');
    expect(labels(57, 3, false)[0]).toBe('T19');
    expect(labels(180, 3, false)).toEqual(['T20 T20 T20']);
  });

  it('sortie simple : un seul ordre par ensemble de fléchettes', () => {
    // À note égale, la plus forte d'abord ; sinon l'ordre le mieux noté (18 D20, pas D20 18).
    expect(labels(61, 2, false)).toEqual(['T20 1', 'T19 4', 'T18 7']);
    expect(labels(58, 2, false)).toEqual(['18 D20', 'T19 1', 'T18 4']);
  });

  it('toute suggestion est juste, sans doublon', () => {
    for (const out of [true, false]) for (const left of [1, 2, 3]) for (let n = 1; n <= 180; n++) {
      const routes = suggestFinishes(n, left, out);
      expect(routes.length).toBeLessThanOrEqual(MAX_FINISHES);
      // Les mêmes fléchettes dans un autre ordre sont aussi un doublon.
      const sets = routes.map((r) => r.map(dartLabel).sort().join(' '));
      expect(new Set(sets).size, `${n} à ${left} fléchettes`).toBe(routes.length);
      for (const r of routes) {
        expect(r.reduce((sum, d) => sum + dartValue(d), 0)).toBe(n);
        expect(r.length).toBeLessThanOrEqual(left);
        if (out) expect(isDouble(r[r.length - 1])).toBe(true);
      }
    }
  });

  it('entrées hors limites', () => {
    expect(labels(0, 3, true)).toEqual([]);
    expect(labels(501, 3, true)).toEqual([]);
    expect(labels(40, 0, true)).toEqual([]);
  });
});
