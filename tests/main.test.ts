import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { saveKillerGame } from '../src/storage';
import { navigate } from '../src/ui/router';

// Module virtuel de vite-plugin-pwa, présent au build seulement.
vi.mock('virtual:pwa-register', () => ({ registerSW: () => async () => {} }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 0, 6, 23, 59) });
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="#2b2d33">';
  document.body.innerHTML = '<main id="app"></main>';
});

afterEach(() => {
  vi.useRealTimers();
});

it('thème de Noël posé au démarrage, puis réévalué à chaque changement d’écran', async () => {
  const themed = () => document.documentElement.classList.contains('noel');
  const color = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content;
  await import('../src/main');
  expect(themed()).toBe(true);
  expect(color()).not.toBe('#2b2d33');

  // La période se termine pendant que l'application est ouverte.
  vi.setSystemTime(new Date(2027, 0, 7));
  navigate('setup');
  expect(themed()).toBe(false);
  expect(color()).toBe('#2b2d33');

  vi.setSystemTime(new Date(2027, 11, 1));
  navigate('home');
  expect(themed()).toBe(true);
});

it('une partie de Killer gagnée ouvre la fenêtre de victoire', async () => {
  await import('../src/main');
  saveKillerGame({
    players: ['Tom', 'Léa'],
    numbers: [8, 15],
    settings: { lives: 3, doublesOnly: false },
    log: [
      { kind: 'dart', segment: 8, multiplier: 1 },
      { kind: 'dart', segment: 15, multiplier: 3 },
    ],
  });
  navigate('game');
  expect(document.querySelector('#victory .winner-name')?.textContent).toBe('Tom');
});
