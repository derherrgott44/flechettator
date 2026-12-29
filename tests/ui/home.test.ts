import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import { fr } from '../../src/i18n/fr';
import { loadNoel, saveGame, saveNoel, saveX01Game } from '../../src/storage';
import type { StateMessage } from '../../src/tv/protocol';
import { onPublish } from '../../src/tv/publish';
import { navigate } from '../../src/ui/router';

const IN_SEASON = new Date(2026, 11, 24);
const OFF_SEASON = new Date(2026, 5, 1);
/** Tout ce que le thème ajoute aux écrans, bouton compris. */
const ADDED = '.noel-decor, .noel-logo, .noel-hat, .noel-edge, .garland, .snow, .noel-ground, .noel-toggle';

const query = (selector: string) => document.querySelector<HTMLElement>(selector);
const toggle = () => query('.noel-toggle') as HTMLButtonElement;
const themed = () => document.documentElement.classList.contains('noel');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: IN_SEASON });
  localStorage.clear();
  document.documentElement.className = '';
  document.body.innerHTML = '<main id="app"></main>';
});

afterEach(() => {
  onPublish(null);
  document.documentElement.className = '';
  vi.useRealTimers();
});

describe('accueil en période de Noël', () => {
  it('décor complet et bouton enfoncé', () => {
    navigate('home');
    for (const part of ['.garland', '.snow', '.noel-ground', '.noel-hat']) expect(query(part), part).not.toBeNull();
    expect(toggle().getAttribute('aria-label')).toBe(fr.noelTheme);
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
  });

  it('le bouton est le premier de l’accueil, même remis après une coupure', () => {
    navigate('home');
    expect(query('#app button')).toBe(toggle());
    toggle().click();
    toggle().click();
    expect(query('#app button')).toBe(toggle());
  });

  it('le décor est ignoré des lecteurs d’écran', () => {
    navigate('home');
    for (const part of ['.noel-decor', '.noel-hat']) expect(query(part)!.getAttribute('aria-hidden')).toBe('true');
    expect(toggle().querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('thème coupé auparavant : ni décor ni classe, mais le bouton reste', () => {
    saveNoel(false);
    navigate('home');
    expect(query('.noel-decor')).toBeNull();
    expect(query('.noel-hat')).toBeNull();
    expect(themed()).toBe(false);
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
  });

  it('un appui coupe le thème, le suivant le remet', () => {
    navigate('home');
    const button = toggle();
    const logo = query('.logo');
    button.focus();
    button.click();
    expect(query('.noel-decor')).toBeNull();
    expect(query('.noel-hat')).toBeNull();
    expect(query('.noel-logo')).toBeNull();
    expect(themed()).toBe(false);
    expect(loadNoel()).toBe(false);
    expect(toggle().getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(button);

    button.click();
    expect(document.querySelectorAll('.noel-decor, .noel-hat')).toHaveLength(2);
    expect(query('.logo')).toBe(logo);
    expect(themed()).toBe(true);
    expect(loadNoel()).toBe(true);
    expect(toggle().getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(button);
  });

  it('chaque appui prévient aussitôt la télé', () => {
    navigate('home');
    const sent: StateMessage[] = [];
    onPublish((message) => {
      if (message.t === 'state') sent.push(message);
    });
    toggle().click();
    toggle().click();
    expect(sent.map(({ live, game, noel }) => ({ live, game, noel }))).toEqual([
      { live: false, game: null, noel: false },
      { live: false, game: null, noel: true },
    ]);
  });

  it('fin de la période pendant que l’accueil est affiché : l’appui ne remet pas le thème', () => {
    saveNoel(false);
    navigate('home');
    vi.setSystemTime(OFF_SEASON);
    toggle().click();
    expect(query('.noel-decor')).toBeNull();
    expect(themed()).toBe(false);
  });
});

it('accueil hors période : ni décor ni bouton', () => {
  vi.setSystemTime(OFF_SEASON);
  navigate('home');
  expect(document.querySelectorAll(ADDED)).toHaveLength(0);
});

describe('écrans de partie', () => {
  const open = {
    'Cricket': () => saveGame({ players: ['Léa', 'Tom'], log: [], numbers: classicNumbers() }),
    '301 / 501': () =>
      saveX01Game({ players: ['Léa', 'Tom'], settings: { start: 501, doubleIn: false, doubleOut: true }, log: [] }),
  };

  it.each(Object.entries(open))('%s : liseré seul avec le thème, rien sans lui', (_, save) => {
    save();
    navigate('game');
    expect(document.querySelectorAll(ADDED)).toHaveLength(1);
    expect(query('.noel-edge')!.getAttribute('aria-hidden')).toBe('true');
    saveNoel(false);
    navigate('game');
    expect(document.querySelectorAll(ADDED)).toHaveLength(0);
    saveNoel(true);
    vi.setSystemTime(OFF_SEASON);
    navigate('game');
    expect(document.querySelectorAll(ADDED)).toHaveLength(0);
  });
});

it('préparation : le liseré de neige seulement', () => {
  navigate('setup');
  expect([...document.querySelectorAll(ADDED)].map((el) => el.getAttribute('class'))).toEqual(['noel-edge']);
});
