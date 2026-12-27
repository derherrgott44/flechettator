import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyNoel, isNoelOn, isNoelSeason } from '../src/noel';
import { saveNoel } from '../src/storage';

afterEach(() => {
  vi.useRealTimers();
});

describe('isNoelSeason', () => {
  it.each([
    ['30 novembre 23 h 59', new Date(2026, 10, 30, 23, 59, 59), false],
    ['1er décembre 0 h', new Date(2026, 11, 1), true],
    ['31 décembre 23 h 59', new Date(2026, 11, 31, 23, 59, 59), true],
    ['1er janvier 0 h', new Date(2027, 0, 1), true],
    ['6 janvier 23 h 59', new Date(2027, 0, 6, 23, 59, 59), true],
    ['7 janvier 0 h', new Date(2027, 0, 7), false],
    ['1er juin', new Date(2026, 5, 1), false],
    ['6 février', new Date(2027, 1, 6), false],
  ])('%s', (_, date, expected) => {
    expect(isNoelSeason(date)).toBe(expected);
  });

  it('sans argument : la date du jour', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24) });
    expect(isNoelSeason()).toBe(true);
    vi.setSystemTime(new Date(2026, 6, 14));
    expect(isNoelSeason()).toBe(false);
  });
});

describe('isNoelOn', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 24) });
  });

  it('en période : actif, sauf si l’utilisateur l’a coupé', () => {
    expect(isNoelOn()).toBe(true);
    saveNoel(false);
    expect(isNoelOn()).toBe(false);
    saveNoel(true);
    expect(isNoelOn()).toBe(true);
  });

  it('hors période : jamais actif', () => {
    vi.setSystemTime(new Date(2027, 0, 7));
    saveNoel(true);
    expect(isNoelOn()).toBe(false);
  });
});

describe('applyNoel', () => {
  afterEach(() => {
    document.head.innerHTML = '';
    document.documentElement.className = '';
  });

  it('pose puis retire la classe et la couleur de la barre du navigateur', () => {
    document.head.innerHTML = '<meta name="theme-color" content="#2b2d33">';
    const color = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content;
    applyNoel(true);
    expect(document.documentElement.classList.contains('noel')).toBe(true);
    expect(color()).not.toBe('#2b2d33');
    applyNoel(false);
    expect(document.documentElement.classList.contains('noel')).toBe(false);
    expect(color()).toBe('#2b2d33');
  });

  it('page sans couleur de barre : aucune erreur', () => {
    expect(() => applyNoel(true)).not.toThrow();
  });
});
