import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import { saveClockGame, saveGame, saveKillerGame, saveX01Game } from '../../src/storage';
import { openDialog } from '../../src/ui/dialog';
import { openHandicap } from '../../src/ui/handicap';
import { showReveal } from '../../src/ui/draw';
import { loadClock, navigate } from '../../src/ui/router';
import { showVolleyMessage } from '../../src/ui/volley-message';

const app = (): HTMLElement => document.querySelector<HTMLElement>('#app')!;
const PLAYERS = ['Tom', 'Léa'];

/** Surfaces du téléphone et leur décor de Noël ; à compléter avec toute nouvelle surface (CLAUDE.md). */
const SURFACES: [name: string, show: () => void | Promise<void>, decor: string][] = [
  ['accueil', () => navigate('home'), '.home .noel-decor'],
  ['préparation', () => navigate('setup'), '.screen > .noel-edge'],
  [
    'Cricket',
    () => {
      saveGame({ players: PLAYERS, log: [], numbers: classicNumbers() });
      navigate('game');
    },
    '.game > .noel-edge',
  ],
  [
    '301',
    () => {
      saveX01Game({ players: PLAYERS, settings: { start: 301, doubleIn: false, doubleOut: false }, log: [] });
      navigate('game');
    },
    '.screen > .noel-edge',
  ],
  [
    'Killer',
    () => {
      saveKillerGame({ players: PLAYERS, numbers: [8, 15], settings: { lives: 5, doublesOnly: false }, log: [] });
      navigate('game');
    },
    '.killer > .noel-edge',
  ],
  [
    'Tour de l’horloge',
    async () => {
      saveClockGame({ players: PLAYERS, settings: { fast: false, bull: false }, log: [] });
      const { render } = await loadClock();
      render(app());
    },
    '.clock > .noel-edge',
  ],
  ['fenêtre', () => void openDialog({ title: 'Titre', actions: [] }), '.dialog-panel > .noel-panel .noel-edge'],
  [
    'règles du jeu',
    () => {
      navigate('setup');
      document.querySelector<HTMLElement>('#rules')!.click();
    },
    '.dialog-panel > .noel-panel .noel-edge',
  ],
  [
    'handicap',
    () => openHandicap('x01', 501, ['Tom', 'Léa'], new Map(), () => {}),
    '.dialog-panel > .noel-panel .noel-edge',
  ],
  ['annonce d’un tirage', () => void showReveal(app(), 'Titre', document.createElement('ol'), 1000), '.order-reveal > .noel-decor'],
  [
    'message de volée',
    () => void showVolleyMessage(app(), app(), { name: 'Tom', points: 60, bust: false, opened: true, remaining: 241, color: 'red' }),
    '.volley-message > .noel-edge',
  ],
];

describe('thème de Noël sur toutes les surfaces du téléphone', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '<main id="app"></main>';
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(SURFACES)('%s : habillée en décembre, sans décor en juin', async (_, show, decor) => {
    for (const [now, on] of [['2026-12-24T12:00', true], ['2026-06-15T12:00', false]] as const) {
      vi.useFakeTimers({ now: new Date(now) });
      document.body.innerHTML = '<main id="app"></main>';
      await show();
      expect(document.querySelector(decor) !== null).toBe(on);
      expect(document.querySelector('[class*="noel-edge"], .noel-decor, .noel-panel') !== null).toBe(on);
    }
  });
});
