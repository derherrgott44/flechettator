import { beforeEach, describe, expect, it } from 'vitest';
import { CLASSIC_TARGETS, type GameNumbers, classicNumbers } from '../src/cricket/numbers';
import type { Mark } from '../src/cricket/types';
import {
  SCHEMA_VERSION,
  clearGame,
  forgetPlayer,
  loadGame,
  loadGameKind,
  loadNoel,
  loadNumbersSettings,
  loadRandomOrder,
  loadRecentPlayers,
  loadTvCode,
  loadTvHostCode,
  loadVariant,
  loadX01Preferences,
  parseSavedGame,
  rememberPlayers,
  saveNoel,
  saveNumbersSettings,
  saveRandomOrder,
  saveGame,
  saveGameKind,
  saveTvCode,
  saveTvHostCode,
  saveVariant,
  saveX01Game,
  saveX01Preferences,
  startFromPreferences,
} from '../src/storage';

const numbers = classicNumbers();
const X = { start: 501, doubleIn: false, doubleOut: true };

beforeEach(() => {
  localStorage.clear();
});

describe('sauvegarde de la partie', () => {
  it('relit la partie enregistrée avec la version du schéma', () => {
    const players = ['Léa', 'Tom'];
    const log: Mark[] = [
      { player: 0, target: 20 },
      { player: 1, target: 25 },
    ];
    saveGame({ players, log, numbers });
    expect(loadGame()).toEqual({ status: 'ok', game: { v: 4, game: 'cricket', players, log, numbers, variant: 'standard' } });
  });

  it('renvoie none quand rien n’est stocké', () => {
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('renvoie none quand le JSON est invalide', () => {
    localStorage.setItem('flechettator.game', '{');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('renvoie none quand la structure est invalide', () => {
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: 'Léa', log: [] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: [1, 2], log: [] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: ['Léa'] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem('flechettator.game', 'null');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('renvoie none quand le nombre de joueurs n’est pas entre 1 et 6', () => {
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: [], log: [] }));
    expect(loadGame()).toEqual({ status: 'none' });
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 1, players: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], log: [] }),
    );
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it.each<[string, Record<string, unknown>]>([
    ['X01', { v: SCHEMA_VERSION, game: 'x01', settings: X, log: [] }],
    ['Cricket', { v: SCHEMA_VERSION, game: 'cricket', numbers, variant: 'standard', log: [] }],
  ])('relit une partie à 6 joueurs, refuse 7 : %s', (_, game) => {
    const names = (count: number) => Array.from({ length: count }, (_, i) => `Joueur ${i + 1}`);
    expect(parseSavedGame({ ...game, players: names(6) })).toEqual({ ...game, players: names(6) });
    expect(parseSavedGame({ ...game, players: names(7) })).toBeNull();
  });

  it('écarte les entrées du journal qui ne sont pas des objets', () => {
    const mark = { player: 0, target: 20 };
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 1, players: ['Léa'], log: [null, 3, mark, 'x', true, mark] }),
    );
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 4, game: 'cricket', players: ['Léa'], log: [mark, mark], numbers, variant: 'standard' },
    });
  });

  it('signale une version incompatible puis efface la sauvegarde', () => {
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 99, players: ['Léa'], log: [] }));
    expect(loadGame()).toEqual({ status: 'incompatible' });
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('sauvegarde et relit les numéros de la partie', () => {
    const drawn: GameNumbers = { mode: 'random', includeBull: false, targets: [19, 12, 8, 7, 5, 2, 1] };
    saveGame({ players: ['Léa'], log: [], numbers: drawn });
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 4, game: 'cricket', players: ['Léa'], log: [], numbers: drawn, variant: 'standard' },
    });
  });

  it('relit une partie v1 en Classique, journal intact', () => {
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 1, players: ['A', 'B'], log: [{ player: 0, target: 20 }] }),
    );
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 4, game: 'cricket', players: ['A', 'B'], log: [{ player: 0, target: 20 }], numbers, variant: 'standard' },
    });
  });

  it('v2 aux numéros invalides : none, sauvegarde conservée', () => {
    const invalid = [
      undefined,
      { mode: 'classic', includeBull: true, targets: [20, 19, 18, 17, 16, 15] },
      { mode: 'foo', includeBull: true, targets: [...CLASSIC_TARGETS] },
      { mode: 'random', includeBull: 'oui', targets: [...CLASSIC_TARGETS] },
    ];
    for (const bad of invalid) {
      const raw = JSON.stringify({ v: 2, players: ['Léa'], log: [], numbers: bad });
      localStorage.setItem('flechettator.game', raw);
      expect(loadGame()).toEqual({ status: 'none' });
      expect(localStorage.getItem('flechettator.game')).toBe(raw);
    }
  });

  it('enregistre et relit la variante de la partie', () => {
    saveGame({ players: ['Léa', 'Tom'], log: [], numbers: classicNumbers(), variant: 'cutthroat' });
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 4, game: 'cricket', players: ['Léa', 'Tom'], log: [], numbers: classicNumbers(), variant: 'cutthroat' },
    });
  });

  it('sans variante, saveGame enregistre Standard', () => {
    saveGame({ players: ['Léa'], log: [], numbers: classicNumbers() });
    expect(JSON.parse(localStorage.getItem('flechettator.game')!).variant).toBe('standard');
  });

  it('v2 relue en Standard', () => {
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 2, players: ['A', 'B'], log: [{ player: 0, target: 20 }], numbers }),
    );
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 4, game: 'cricket', players: ['A', 'B'], log: [{ player: 0, target: 20 }], numbers, variant: 'standard' },
    });
  });

  it('v3 avec une variante invalide → none, sauvegarde conservée', () => {
    const raw = JSON.stringify({ v: 3, players: ['A', 'B'], log: [], numbers: classicNumbers(), variant: 'nope' });
    localStorage.setItem('flechettator.game', raw);
    expect(loadGame()).toEqual({ status: 'none' });
    expect(localStorage.getItem('flechettator.game')).toBe(raw);
  });

  it('partie solo relue en Standard', () => {
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 3, players: ['A'], log: [], numbers: classicNumbers(), variant: 'cutthroat' }),
    );
    expect(loadGame()).toMatchObject({ status: 'ok', game: { variant: 'standard' } });
  });

  it('clearGame efface la sauvegarde', () => {
    saveGame({ players: ['Léa'], log: [], numbers });
    clearGame();
    expect(loadGame()).toEqual({ status: 'none' });
  });
});

describe('joueurs récents', () => {
  it('renvoie une liste vide quand rien n’est stocké ou que la valeur est invalide', () => {
    expect(loadRecentPlayers()).toEqual([]);
    localStorage.setItem('flechettator.recentPlayers', '{');
    expect(loadRecentPlayers()).toEqual([]);
    localStorage.setItem('flechettator.recentPlayers', JSON.stringify({ a: 1 }));
    expect(loadRecentPlayers()).toEqual([]);
  });

  it('place les derniers noms en tête, sans doublon quelle que soit la casse', () => {
    rememberPlayers(['Léa', 'Tom']);
    rememberPlayers(['tom', 'Max']);
    expect(loadRecentPlayers()).toEqual(['tom', 'Max', 'Léa']);
  });

  it('conserve au plus 10 noms', () => {
    rememberPlayers(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L']);
    expect(loadRecentPlayers()).toHaveLength(10);
  });

  it('oublie un joueur quelle que soit la casse, sans toucher aux autres ni à la partie', () => {
    rememberPlayers(['Léa', 'Tom', 'Max']);
    saveGame({ players: ['Tom', 'Léa'], log: [{ player: 0, target: 20 }], numbers });
    forgetPlayer('tom');
    expect(loadRecentPlayers()).toEqual(['Léa', 'Max']);
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 4, game: 'cricket', players: ['Tom', 'Léa'], log: [{ player: 0, target: 20 }], numbers, variant: 'standard' },
    });
  });

  it('ne fait rien quand le joueur à oublier est inconnu ou la liste vide', () => {
    forgetPlayer('Léa');
    expect(loadRecentPlayers()).toEqual([]);
    rememberPlayers(['Léa']);
    forgetPlayer('Zoé');
    expect(loadRecentPlayers()).toEqual(['Léa']);
  });
});

describe('ordre aléatoire', () => {
  it('est désactivé par défaut ou si la valeur stockée est invalide', () => {
    expect(loadRandomOrder()).toBe(false);
    localStorage.setItem('flechettator.randomOrder', '"oui"');
    expect(loadRandomOrder()).toBe(false);
  });

  it('mémorise le choix', () => {
    saveRandomOrder(true);
    expect(loadRandomOrder()).toBe(true);
    saveRandomOrder(false);
    expect(loadRandomOrder()).toBe(false);
  });
});

describe('réglages des numéros', () => {
  it('absents ou illisibles : Classique, Bull inclus, sélection Classique', () => {
    const defaults = { mode: 'classic', custom: [...CLASSIC_TARGETS], includeBull: true };
    expect(loadNumbersSettings()).toEqual(defaults);
    localStorage.setItem('flechettator.numbers', '{');
    expect(loadNumbersSettings()).toEqual(defaults);
  });

  it('mémorisés tels quels, sélection incomplète comprise', () => {
    const settings = { mode: 'custom', custom: [20, 3], includeBull: false } as const;
    saveNumbersSettings({ ...settings, custom: [...settings.custom] });
    expect(loadNumbersSettings()).toEqual(settings);
  });

  it('corrompus : nettoyés (cases valides, sans doublon, triées, 7 au plus)', () => {
    localStorage.setItem(
      'flechettator.numbers',
      JSON.stringify({
        mode: 'foo',
        custom: [20, 20, 0, 21, '5', 3, 4, 6, 7, 8, 9, 10],
        includeBull: 'oui',
      }),
    );
    expect(loadNumbersSettings()).toEqual({
      mode: 'classic',
      custom: [20, 10, 9, 8, 7, 6, 4],
      includeBull: true,
    });
  });

  it('sélection absente ou qui n’est pas un tableau : Classique', () => {
    localStorage.setItem('flechettator.numbers', JSON.stringify({ mode: 'random', custom: 7 }));
    expect(loadNumbersSettings()).toEqual({
      mode: 'random',
      custom: [...CLASSIC_TARGETS],
      includeBull: true,
    });
  });
});

describe('réglage de la variante', () => {
  it('Standard par défaut, mémorisé, invalide → Standard', () => {
    expect(loadVariant()).toBe('standard');
    saveVariant('cutthroat');
    expect(loadVariant()).toBe('cutthroat');
    localStorage.setItem('flechettator.variant', '"x"');
    expect(loadVariant()).toBe('standard');
  });
});

describe('partie X01 et réglages (format v4)', () => {
  it('enregistre et relit une partie X01', () => {
    saveX01Game({ players: ['Léa', 'Tom'], settings: X, log: [{ kind: 'volley', total: 60 }] });
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 4, game: 'x01', players: ['Léa', 'Tom'], settings: X, log: [{ kind: 'volley', total: 60 }] },
    });
  });

  it('n’enregistre pas le mode de saisie dans les réglages de la partie', () => {
    saveX01Game({ players: ['Léa'], settings: X, log: [] });
    expect(JSON.parse(localStorage.getItem('flechettator.game')!).settings).toEqual(X);
  });

  it('v4 X01 portant encore settings.input : lisible, champ ignoré', () => {
    for (const input of ['dart', 'volley', 'x']) {
      localStorage.setItem(
        'flechettator.game',
        JSON.stringify({ v: 4, game: 'x01', players: ['A'], settings: { ...X, input }, log: [] }),
      );
      const saved = loadGame();
      expect(saved).toEqual({ status: 'ok', game: { v: 4, game: 'x01', players: ['A'], settings: X, log: [] } });
    }
  });

  it('v3 relue comme Cricket', () => {
    localStorage.setItem(
      'flechettator.game',
      JSON.stringify({ v: 3, players: ['A', 'B'], log: [], numbers: classicNumbers(), variant: 'cutthroat' }),
    );
    expect(loadGame()).toMatchObject({ status: 'ok', game: { v: 4, game: 'cricket', variant: 'cutthroat' } });
  });

  it('X01 avec un départ hors bornes → none, sauvegarde conservée', () => {
    const raw = JSON.stringify({ v: 4, game: 'x01', players: ['A'], settings: { ...X, start: 1 }, log: [] });
    localStorage.setItem('flechettator.game', raw);
    expect(loadGame()).toEqual({ status: 'none' });
    expect(localStorage.getItem('flechettator.game')).toBe(raw);
  });

  it('réglages X01 : défauts, mémorisation, nettoyage', () => {
    expect(loadX01Preferences()).toEqual({ preset: 501, custom: '', doubleIn: false, doubleOut: true, input: 'volley' });
    saveX01Preferences({ preset: 'custom', custom: '1001', doubleIn: true, doubleOut: false, input: 'dart' });
    expect(loadX01Preferences().custom).toBe('1001');
    localStorage.setItem('flechettator.x01', JSON.stringify({ preset: 42, input: 'x' }));
    expect(loadX01Preferences()).toMatchObject({ preset: 501, input: 'volley', doubleOut: true });
  });

  it('startFromPreferences', () => {
    const p = loadX01Preferences();
    expect(startFromPreferences({ ...p, preset: 301 })).toBe(301);
    expect(
      ['2', '9999', '1', '10000', '', '12.5', 'abc'].map((custom) =>
        startFromPreferences({ ...p, preset: 'custom', custom }),
      ),
    ).toEqual([2, 9999, null, null, null, null, null]);
  });

  it('jeu mémorisé : Cricket par défaut', () => {
    expect(loadGameKind()).toBe('cricket');
    saveGameKind('x01');
    expect(loadGameKind()).toBe('x01');
  });
});

it('codes de la télé : mémorisés à part, oubli, valeur illisible', () => {
  expect([loadTvCode(), loadTvHostCode()]).toEqual([null, null]);
  saveTvCode('482915');
  saveTvHostCode('111222');
  expect([loadTvCode(), loadTvHostCode()]).toEqual(['482915', '111222']);
  saveTvCode(null);
  expect([loadTvCode(), loadTvHostCode()]).toEqual([null, '111222']);
  localStorage.setItem('flechettator.tvCode', '482915');
  expect(loadTvCode()).toBeNull();
});

it('thème de Noël : actif par défaut ou si la valeur est invalide, mémorisé sinon', () => {
  expect(loadNoel()).toBe(true);
  saveNoel(false);
  expect(localStorage.getItem('flechettator.noel')).toBe('false');
  expect(loadNoel()).toBe(false);
  saveNoel(true);
  expect(loadNoel()).toBe(true);
  for (const invalid of ['', '0', 'null', '"false"', '{']) {
    localStorage.setItem('flechettator.noel', invalid);
    expect(loadNoel(), invalid).toBe(true);
  }
});
