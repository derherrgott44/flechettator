import { describe, expect, it } from 'vitest';
import {
  ALL_TARGETS,
  CLASSIC_TARGETS,
  TARGET_COUNT,
  drawTargets,
  isTarget,
  isValidTargets,
  sortTargets,
} from '../../src/cricket/numbers';

describe('cases du Cricket', () => {
  it('Classique : 20 à 15 puis Bull, 7 cases', () => {
    expect(CLASSIC_TARGETS).toEqual([20, 19, 18, 17, 16, 15, 25]);
    expect(TARGET_COUNT).toBe(7);
  });

  it('ALL_TARGETS : 1 à 20 puis Bull', () => {
    expect(ALL_TARGETS).toEqual([...Array.from({ length: 20 }, (_, i) => i + 1), 25]);
  });

  it('sortTargets : décroissant, Bull en dernier, sans modifier l’original', () => {
    const input = [25, 3, 20, 14];
    expect(sortTargets(input)).toEqual([20, 14, 3, 25]);
    expect(input).toEqual([25, 3, 20, 14]);
  });

  it('isTarget : 1 à 20 et 25 seulement', () => {
    expect([1, 20, 25].every(isTarget)).toBe(true);
    expect([0, 21, 24, 26, 2.5, '5', null].some(isTarget)).toBe(false);
  });

  it('isValidTargets : exactement 7 cases valides et distinctes', () => {
    expect(isValidTargets([...CLASSIC_TARGETS])).toBe(true);
    expect(isValidTargets([20, 19, 18, 17, 16, 15])).toBe(false);
    expect(isValidTargets([20, 20, 18, 17, 16, 15, 25])).toBe(false);
    expect(isValidTargets([21, 19, 18, 17, 16, 15, 25])).toBe(false);
    expect(isValidTargets([0, 19, 18, 17, 16, 15, 25])).toBe(false);
    expect(isValidTargets(['20', 19, 18, 17, 16, 15, 25])).toBe(false);
    expect(isValidTargets(null)).toBe(false);
  });
});

describe('drawTargets', () => {
  it('avec Bull : 6 numéros de 1 à 20 + 25, triés', () => {
    for (let k = 0; k < 50; k++) {
      const t = drawTargets(true);
      expect(isValidTargets(t)).toBe(true);
      expect(t.at(-1)).toBe(25);
      expect(t).toEqual(sortTargets(t));
    }
  });

  it('sans Bull : 7 numéros de 1 à 20, triés', () => {
    for (let k = 0; k < 50; k++) {
      const t = drawTargets(false);
      expect(isValidTargets(t)).toBe(true);
      expect(t).not.toContain(25);
      expect(t).toEqual(sortTargets(t));
    }
  });

  it('tirage déterministe (random toujours 0) : valide et sans Bull', () => {
    const t = drawTargets(false, () => 0);
    expect(isValidTargets(t)).toBe(true);
    expect(t).not.toContain(25);
  });
});
