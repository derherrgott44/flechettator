import { describe, expect, it } from 'vitest';
import { computeState, isDeadTarget } from '../../src/cricket/engine';
import { type MarkShape, markPaths } from '../../src/cricket/marks';
import { CLASSIC_TARGETS } from '../../src/cricket/numbers';
import type { Mark, Variant } from '../../src/cricket/types';

const SHAPE: MarkShape = { strokes: ['a', 'b'], ring: 'rond', center: 20, radius: 10 };
const hits = (player: number, target: number, count: number): Mark[] => Array(count).fill({ player, target });
const play = (log: Mark[], closes: number[], variant: Variant = 'standard') =>
  computeState(closes.length, log, CLASSIC_TARGETS, variant, closes);

describe('markPaths', () => {
  it('sans handicap : « / », « ✕ », puis le cercle entier', () => {
    expect([0, 1, 2, 3, 9].map((marks) => markPaths(SHAPE, marks, 3))).toEqual([[], ['a'], ['a', 'b'], ['a', 'b', 'rond'], ['a', 'b', 'rond']]);
  });

  it('à 2 touches, la première donne « ✕ »', () => {
    expect([1, 2].map((marks) => markPaths(SHAPE, marks, 2))).toEqual([['a', 'b'], ['a', 'b', 'rond']]);
  });

  it('à 4 et 5 touches, le cercle se ferme en morceaux qui se suivent', () => {
    for (const close of [4, 5]) {
      const arcs = markPaths(SHAPE, close, close).slice(2);
      expect(arcs).toHaveLength(close - 2);
      const ends = arcs.map((d) => /^M(\S+ \S+)A.* 1 (\S+ \S+)$/.exec(d)!.slice(1));
      ends.forEach(([from], i) => expect(from).toBe(ends.at(i - 1)![1].replace('-0.00', '0.00')));
      expect(markPaths(SHAPE, close - 1, close)).toHaveLength(close - 1);
    }
  });
});

describe('Cricket avec handicap', () => {
  it('chacun ferme avec ses touches, puis marque', () => {
    const state = play([...hits(0, 20, 5), ...hits(1, 20, 1)], [5, 2]);
    expect(state.players.map((p) => p.score)).toEqual([0, 0]);
    expect(play([...hits(0, 20, 6), ...hits(1, 20, 1)], [5, 2]).players[0].score).toBe(20);
    expect(isDeadTarget(play([...hits(0, 20, 5), ...hits(1, 20, 2)], [5, 2]), 20)).toBe(true);
  });

  it('3 touches ne suffisent pas à celui qui en doit 5 : il reste ouvert', () => {
    const log = [...hits(0, 20, 3), ...hits(1, 20, 3)];
    expect(play(log, [5, 2]).players[1].score).toBe(20);
    expect(play(log, [5, 2], 'cutthroat').players.map((p) => p.score)).toEqual([20, 0]);
  });

  it('gagne en fermant tout avec ses propres touches', () => {
    const all = (player: number, count: number): Mark[] => CLASSIC_TARGETS.flatMap((t) => hits(player, t, count));
    expect(play(all(1, 2), [5, 2]).winner).toBe(1);
    expect(play(all(0, 4), [5, 2]).winner).toBeNull();
    expect(play(all(0, 5), [5, 2]).winner).toBe(0);
  });
});
