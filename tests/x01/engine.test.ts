import { describe, expect, it } from 'vitest';
import {
  computeX01,
  dartLabel,
  dartValue,
  isDouble,
  isPossibleVolley,
  isValidDart,
  needsDoubleConfirm,
} from '../../src/x01/engine';
import type { Dart, Volley, X01Entry, X01Settings } from '../../src/x01/types';

/** Fléchette sur `segment` avec `multiplier` (simple par défaut). */
function d(segment: number, multiplier: 1 | 2 | 3 = 1): Dart {
  return { kind: 'dart', segment, multiplier };
}

/** Volée saisie par son total, avec la réponse éventuelle à « Fini sur un double ? ». */
function v(total: number, doubleFinish?: boolean): Volley {
  return doubleFinish === undefined ? { kind: 'volley', total } : { kind: 'volley', total, doubleFinish };
}

const S: X01Settings = { start: 501, doubleIn: false, doubleOut: true };

describe('fléchettes et volées', () => {
  it('valeurs, doubles et libellés', () => {
    expect(dartValue(d(20, 3))).toBe(60);
    expect(dartValue(d(25, 2))).toBe(50);
    expect(isDouble(d(25, 2))).toBe(true);
    expect(isDouble(d(25))).toBe(false);
    expect([d(20, 3), d(16, 2), d(5), d(25), d(25, 2), d(0)].map(dartLabel)).toEqual(['T20', 'D16', '5', '25', '50', '0']);
    expect(isValidDart(d(25, 3))).toBe(false);
    expect(isValidDart(d(21))).toBe(false);
  });

  it('totaux de volée impossibles', () => {
    const impossible = Array.from({ length: 181 }, (_, t) => t).filter((t) => !isPossibleVolley(t));
    expect(impossible).toEqual([163, 166, 169, 172, 173, 175, 176, 178, 179]);
    expect(isPossibleVolley(181)).toBe(false);
  });
});

describe('computeX01', () => {
  it('3 fléchettes puis la main passe', () => {
    const s = computeX01(2, S, [d(20, 3), d(20, 3), d(20, 3)]);
    expect(s.players[0].remaining).toBe(321);
    expect(s.current).toBe(1);
    expect(s.darts).toEqual([]);
  });

  it('bust à la 2e fléchette', () => {
    // 50 − D20 = 10, puis 20 → −10 : bust, la 3e fléchette n'est pas jouée.
    const t = computeX01(2, { ...S, start: 50 }, [d(20, 2), d(20)]);
    expect(t.players[0].remaining).toBe(50);
    expect(t.players[0].volleys).toBe(1);
    expect(t.current).toBe(1);
    expect(t.lastBust).toBe(true);
  });

  it('sortie double : reste 1 et zéro sans double sont des bust ; zéro sur double gagne', () => {
    expect(computeX01(2, { ...S, start: 21 }, [d(20)]).players[0].remaining).toBe(21);
    expect(computeX01(2, { ...S, start: 20 }, [d(20)]).players[0].remaining).toBe(20);
    const win = computeX01(2, { ...S, start: 50 }, [d(25, 2)]);
    expect(win.winner).toBe(0);
    expect(win.players[0].volleys).toBe(1);
  });

  it('sortie simple : zéro pile gagne, reste 1 autorisé', () => {
    const o = { ...S, doubleOut: false };
    expect(computeX01(2, { ...o, start: 21 }, [d(20)]).players[0].remaining).toBe(1);
    expect(computeX01(2, { ...o, start: 20 }, [d(20)]).winner).toBe(0);
  });

  it('entrée double', () => {
    const s = computeX01(2, { ...S, doubleIn: true }, [d(20, 3), d(16, 2), d(20)]);
    expect(s.players[0]).toMatchObject({ remaining: 449, opened: true, points: 52, volleys: 1 });
  });

  it('fin de volée complète par des ratés', () => {
    const s = computeX01(2, S, [d(20), { kind: 'end' }]);
    expect(s.players[0]).toMatchObject({ remaining: 481, volleys: 1 });
    expect(s.current).toBe(1);
  });

  it('rejouer le journal sans la dernière entrée rend la volée partielle', () => {
    const log: X01Entry[] = [d(20), d(20), d(20)];
    const s = computeX01(2, S, log.slice(0, 2));
    expect(s.current).toBe(0);
    expect(s.darts).toEqual([d(20), d(20)]);
    expect(s.players[0].remaining).toBe(461);
  });

  it('par volée : bust, double demandé, victoire', () => {
    const V = { ...S, start: 100 };
    expect(computeX01(2, V, [v(101)]).players[0].remaining).toBe(100);
    expect(computeX01(2, V, [v(99)]).players[0].remaining).toBe(100);
    expect(computeX01(2, V, [v(100, false)]).winner).toBeNull();
    expect(computeX01(2, V, [v(100, true)]).winner).toBe(0);
    expect(computeX01(2, { ...V, doubleOut: false }, [v(100)]).winner).toBe(0);
  });

  it('par volée : entrée double ouverte par un total > 0', () => {
    const V = { ...S, doubleIn: true };
    expect(computeX01(2, V, [v(0)]).players[0].opened).toBe(false);
    expect(computeX01(2, V, [v(60)]).players[0]).toMatchObject({ opened: true, remaining: 441 });
  });

  it('needsDoubleConfirm', () => {
    const V = { ...S, start: 100 };
    const s = computeX01(2, V, []);
    expect(needsDoubleConfirm(s, V, 100)).toBe(true);
    expect(needsDoubleConfirm(s, V, 60)).toBe(false);
    expect(needsDoubleConfirm(s, { ...V, doubleOut: false }, 100)).toBe(false);
  });

  it('moyenne : un bust compte une volée à 0 point', () => {
    const V = { ...S, start: 100 };
    const s = computeX01(1, V, [v(60), v(60)]);
    expect(s.players[0]).toMatchObject({ remaining: 40, points: 60, volleys: 2 });
  });

  it('entrées ignorées : invalides, après la victoire', () => {
    const s = computeX01(2, { ...S, start: 50 }, [d(25, 3), v(181), v(179), d(25, 2), d(20), v(20)]);
    expect(s.winner).toBe(0);
    expect(s.players[0].remaining).toBe(0);
    expect(s.players[1].remaining).toBe(50);
  });

  it('journal mixte : volée, puis fléchettes, puis volée', () => {
    const log: X01Entry[] = [v(60), v(45), d(20, 3), d(20), { kind: 'end' }, v(100), v(26)];
    const s = computeX01(2, S, log);
    expect(s.players[0]).toMatchObject({ remaining: 335, points: 166, volleys: 3 });
    expect(s.players[1]).toMatchObject({ remaining: 356, points: 145, volleys: 2 });
    expect(s.current).toBe(1);
    expect(s.darts).toEqual([]);
    // Une volée finie fléchette par fléchette passe la main comme une volée par total.
    expect(computeX01(2, S, [d(20), d(20), d(20), v(60)]).players.map((p) => p.remaining)).toEqual([441, 441]);
  });

  it('une volée par total est ignorée tant que la volée en cours a des fléchettes', () => {
    const s = computeX01(2, S, [d(20), v(100), d(5)]);
    expect(s.current).toBe(0);
    expect(s.darts).toEqual([d(20), d(5)]);
    expect(s.players[0].remaining).toBe(476);
    expect(s.players[1].remaining).toBe(501);
    expect(computeX01(2, S, [d(20), v(100), { kind: 'end' }, v(100)]).players.map((p) => p.remaining)).toEqual([
      481, 401,
    ]);
  });

  describe('dernière volée terminée (`lastVolley`)', () => {
    /** Dernière volée de chaque joueur d'une partie à 2 joueurs, après `log`. */
    const last = (settings: X01Settings, log: X01Entry[]) =>
      computeX01(2, settings, log).players.map((p) => p.lastVolley);

    it.each<[string, X01Settings, X01Entry[], { points: number; bust: boolean } | null]>([
      ['journal vide', S, [], null],
      ['volée 100', S, [v(100)], { points: 100, bust: false }],
      ['T20, 5, 20', S, [d(20, 3), d(5), d(20)], { points: 85, bust: false }],
      ['T20, fin de volée', S, [d(20, 3), { kind: 'end' }], { points: 60, bust: false }],
      ['T20 seul : volée en cours', S, [d(20, 3)], null],
      ['bust depuis 81 : T20, T20', { ...S, start: 81 }, [d(20, 3), d(20, 3)], { points: 0, bust: true }],
      [
        'entrée double : seuls les points retenus',
        { ...S, doubleIn: true },
        [d(20), d(20), d(10, 2)],
        { points: 20, bust: false },
      ],
      ['volée gagnante', { ...S, start: 40 }, [d(20, 2)], { points: 40, bust: false }],
    ])('%s', (_, settings, log, expected) => {
      expect(last(settings, log)).toEqual([expected, null]);
    });

    it('remplacée par la volée suivante, gardée pendant celle-ci', () => {
      expect(last(S, [v(100), v(45), d(20)])[0]).toEqual({ points: 100, bust: false });
      expect(last(S, [v(100), v(45), v(26)])).toEqual([
        { points: 26, bust: false },
        { points: 45, bust: false },
      ]);
    });
  });
});
