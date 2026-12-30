import { describe, expect, it } from 'vitest';
import { computeClock, isClockDart } from '../../src/clock/engine';
import type { ClockSettings } from '../../src/clock/types';
import type { Dart } from '../../src/x01/types';

const BASE: ClockSettings = { fast: false, bull: false };
const dart = (segment: number, multiplier: Dart['multiplier'] = 1): Dart => ({ kind: 'dart', segment, multiplier });
const miss = dart(0);
const targets = (count: number, settings: ClockSettings, ...log: Dart[]): number[] =>
  computeClock(count, settings, log).players.map((p) => p.target);
/** Numéros de `from` à `to`, touchés l'un après l'autre. */
const run = (from: number, to: number): Dart[] => Array.from({ length: to - from + 1 }, (_, i) => dart(from + i));

describe('computeClock', () => {
  it('avance d’un numéro par touche ; le tour passe après 3 fléchettes, ratées comprises', () => {
    const state = computeClock(2, BASE, [dart(1), miss, dart(2), dart(1)]);
    expect(state).toMatchObject({ current: 1, winner: null, darts: [dart(1)] });
    expect(state.players.map((p) => p.target)).toEqual([3, 2]);
  });

  it('un double ou un triple vaut un simple, sauf avec « plus vite »', () => {
    expect(targets(1, BASE, dart(1, 2), dart(2, 3))).toEqual([3]);
    expect(targets(1, { ...BASE, fast: true }, dart(1, 2), dart(3, 3))).toEqual([6]);
  });

  it('ignore ce qui n’est pas le numéro visé, sans consommer de fléchette', () => {
    const log = [dart(5), dart(1, 4 as never), { kind: 'end' } as never, dart(1)];
    expect(computeClock(1, BASE, log)).toMatchObject({ darts: [dart(1)] });
  });

  it('le premier au 20 gagne aussitôt ; la suite est ignorée', () => {
    const state = computeClock(1, BASE, [...run(1, 20), miss]);
    expect(state).toMatchObject({ winner: 0, current: 0 });
    expect(state.players[0]).toMatchObject({ thrown: 20, best: 20 });
    expect(isClockDart(state, miss)).toBe(false);
  });

  it('dépasser le 20 suffit, mais on s’arrête toujours à la bulle', () => {
    const fast = { fast: true, bull: false, starts: [15] };
    const log = [...run(15, 18), dart(19, 3)];
    expect(computeClock(1, fast, log).winner).toBe(0);
    const bull = computeClock(1, { ...fast, bull: true }, log);
    expect(bull).toMatchObject({ winner: null });
    expect(bull.players[0].target).toBe(21);
    expect(computeClock(1, { ...fast, bull: true }, [...log, dart(25)]).winner).toBe(0);
    expect(computeClock(1, { ...fast, bull: true }, [...log, dart(25, 2)]).winner).toBe(0);
  });

  it('handicap : chacun part de son numéro', () => {
    expect(targets(2, { ...BASE, starts: [1, 5] }, miss, miss, miss, dart(5))).toEqual([1, 6]);
  });

  it('compte la plus longue série de touches', () => {
    expect(computeClock(1, BASE, [dart(1), dart(2), miss, dart(3)]).players[0]).toMatchObject({ best: 2, streak: 1, thrown: 4 });
  });
});
