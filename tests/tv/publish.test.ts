import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentSetup, currentState, onPublish, publishDraw, publishGame, publishNumbers } from '../../src/tv/publish';
import { TV_PROTOCOL, type StateMessage } from '../../src/tv/protocol';
import { classicNumbers } from '../../src/cricket/numbers';
import type { Mark, Target } from '../../src/cricket/types';
import type { KillerSettings } from '../../src/killer/types';
import { loadGame, loadX01Preferences, saveGame, saveGameKind, saveNoel, saveX01Game, saveX01Preferences } from '../../src/storage';
import { onVictory } from '../../src/ui/game';
import { navigate } from '../../src/ui/router';
import { showVictory, showX01Victory } from '../../src/ui/victory';
import { onX01Victory } from '../../src/ui/x01-game';
import type { X01Entry, X01Input } from '../../src/x01/types';

let app: HTMLElement;
/** Messages reçus par le destinataire, dans l'ordre. */
let sent: StateMessage[];

/** Marques qui ferment tous les numéros de Léa, sauf la dernière marque du Bull. */
const ALMOST_WON: Mark[] = ([20, 19, 18, 17, 16, 15, 25] as Target[])
  .flatMap((target) => [0, 1, 2].map(() => ({ player: 0, target })))
  .slice(0, -1);

beforeEach(() => {
  // Hors période de Noël, quel que soit le jour où tournent les tests.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 5, 1) });
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
  sent = [];
  onVictory(showVictory);
  onX01Victory(showX01Victory);
});

afterEach(() => {
  onPublish(null);
  onVictory(null);
  onX01Victory(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function listen(): void {
  onPublish((message) => {
    if (message.t === 'state') sent.push(message);
  });
}

/** Ouvre une partie X01 Léa / Tom sur le pavé `input`, puis branche le destinataire. */
function startX01(input: X01Input, log: X01Entry[] = [], start = 501): void {
  saveX01Preferences({ ...loadX01Preferences(), input });
  saveX01Game({ players: ['Léa', 'Tom'], settings: { start, doubleIn: false, doubleOut: false }, log });
  navigate('game');
  listen();
}

/** Ouvre une partie de Cricket Léa / Tom, puis branche le destinataire. */
function startCricket(log: Mark[] = []): void {
  saveGame({ players: ['Léa', 'Tom'], log, numbers: classicNumbers() });
  navigate('game');
  listen();
}

function click(selector: string): void {
  const el = document.querySelector<HTMLButtonElement>(selector);
  if (!el) throw new Error(`introuvable : ${selector}`);
  el.click();
}

/** Tape `digits` puis valide la volée. */
function volley(digits: string): void {
  for (const d of digits) click(`button.key[data-key="${d}"]`);
  click('button.volley-submit');
}

/** `live` et journal de chaque message reçu depuis le dernier appel (journal `null` sans partie). */
function received() {
  return sent.splice(0).map(({ live, game }) => ({ live, log: game && game.log }));
}

describe('envoi des saisies', () => {
  it('volée validée, « Corriger » puis « Rétablir »', () => {
    startX01('volley');
    volley('100');
    const log = [{ kind: 'volley', total: 100 }];
    expect(received()).toEqual([{ live: true, log }]);
    click('#undo');
    expect(received()).toEqual([{ live: false, log: [] }]);
    click('#redo');
    expect(received()).toEqual([{ live: true, log }]);
  });

  it('fléchette et « Fin de volée »', () => {
    startX01('dart');
    const dart = { kind: 'dart', segment: 20, multiplier: 1 };
    click('button.segment[data-segment="20"]');
    expect(received()).toEqual([{ live: true, log: [dart] }]);
    click('button.end-volley');
    expect(received()).toEqual([{ live: true, log: [dart, { kind: 'end' }] }]);
  });

  it('marque de Cricket, « Corriger » puis « Rétablir »', () => {
    startCricket();
    click('button.cell[data-player="1"][data-target="20"]');
    const log = [{ player: 1, target: 20 }];
    expect(received()).toEqual([{ live: true, log }]);
    click('#undo');
    expect(received()).toEqual([{ live: false, log: [] }]);
    click('#redo');
    expect(received()).toEqual([{ live: true, log }]);
  });

  it('victoire au Cricket, puis « Corriger » et « Rejouer » depuis la victoire', () => {
    startCricket(ALMOST_WON);
    const win = 'button.cell[data-player="0"][data-target="25"]';
    const won = [...ALMOST_WON, { player: 0, target: 25 }];
    click(win);
    expect(received()).toEqual([{ live: true, log: won }]);
    click('#victory-undo');
    expect(received()).toEqual([{ live: false, log: ALMOST_WON }]);
    click(win);
    received();
    click('#replay');
    expect(received()).toEqual([{ live: false, log: [] }]);
  });

  it('victoire en X01, puis « Corriger » et « Rejouer » depuis la victoire', () => {
    startX01('volley', [], 60);
    volley('60');
    expect(received()).toEqual([{ live: true, log: [{ kind: 'volley', total: 60 }] }]);
    click('#victory-undo');
    expect(received()).toEqual([{ live: false, log: [] }]);
    volley('60');
    received();
    click('#replay');
    expect(received()).toEqual([{ live: false, log: [] }]);
  });
});

describe('envoi aux changements d’écran', () => {
  it('ouverture ou reprise d’une partie : la partie entière, sans `live`', () => {
    listen();
    saveX01Game({
      players: ['Léa', 'Tom'],
      settings: { start: 501, doubleIn: false, doubleOut: true },
      log: [{ kind: 'volley', total: 45 }],
    });
    navigate('game');
    const saved = loadGame();
    if (saved.status !== 'ok') throw new Error('aucune partie sauvegardée');
    expect(sent).toEqual([{ t: 'state', v: TV_PROTOCOL, game: saved.game, live: false, noel: false }]);
  });

  it('accueil et préparation : pas de partie, même si une partie est à reprendre', () => {
    startCricket([{ player: 0, target: 20 }]);
    navigate('home');
    navigate('setup');
    expect(received()).toEqual([
      { live: false, log: null },
      { live: false, log: null },
    ]);
    expect(loadGame().status).toBe('ok');
  });

  it('abandon : pas de partie', () => {
    startCricket([{ player: 0, target: 20 }]);
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    click('#quit');
    click('#abandon-game');
    now.mockReturnValue(2000);
    click('#abandon-game');
    expect(received()).toEqual([{ live: false, log: null }]);
    expect(loadGame().status).toBe('none');
  });

  it('écran de partie sans sauvegarde valide (retour à l’accueil) : jamais de partie', () => {
    listen();
    navigate('game');
    expect(sent.length).toBeGreaterThan(0);
    expect(sent.every((message) => message.game === null)).toBe(true);
  });

  it('un seul envoi par changement, même après plusieurs destinataires', () => {
    listen();
    onPublish(null);
    listen();
    listen();
    navigate('setup');
    expect(sent).toHaveLength(1);
  });
});

describe('currentState', () => {
  it('donne la partie affichée et reprend `live`', () => {
    startCricket([{ player: 0, target: 20 }]);
    expect(currentState(true)).toMatchObject({ t: 'state', v: TV_PROTOCOL, live: true, game: { game: 'cricket' } });
    navigate('home');
    expect(currentState(false)).toEqual({ t: 'state', v: TV_PROTOCOL, game: null, live: false, noel: false });
  });

  it('transmet le thème de Noël du téléphone : période et réglage', () => {
    vi.setSystemTime(new Date(2026, 11, 24));
    expect(currentState(false).noel).toBe(true);
    saveNoel(false);
    expect(currentState(false).noel).toBe(false);
  });
});

describe('publishDraw', () => {
  const draw = { players: ['Léa', 'Tom'], order: [1, 0] };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('transmet le mélange puis l’annonce', () => {
    const send = vi.fn();
    onPublish(send);
    publishDraw({ ...draw, phase: 'shuffle' });
    publishDraw({ ...draw, phase: 'reveal' });
    expect(send.mock.calls).toEqual([
      [{ t: 'draw', ...draw, phase: 'shuffle' }],
      [{ t: 'draw', ...draw, phase: 'reveal' }],
    ]);
  });

  it('téléphone en animations réduites, donc sans mélange : l’annonce seulement', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    const send = vi.fn();
    onPublish(send);
    publishDraw({ ...draw, phase: 'shuffle' });
    publishDraw({ ...draw, phase: 'reveal' });
    expect(send.mock.calls).toEqual([[{ t: 'draw', ...draw, phase: 'reveal' }]]);
  });

  it('sans destinataire, ou si l’envoi échoue : aucune erreur', () => {
    expect(() => publishDraw({ ...draw, phase: 'shuffle' })).not.toThrow();
    onPublish(() => {
      throw new Error('liaison fermée');
    });
    expect(() => publishDraw({ ...draw, phase: 'reveal' })).not.toThrow();
  });
});

describe('publishNumbers', () => {
  const settings: KillerSettings = { lives: 5, doublesOnly: false };
  const numbers = { players: ['Léa', 'Tom'], numbers: [8, 15], settings };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('transmet les numéros, même si le téléphone réduit les animations', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const send = vi.fn();
    onPublish(send);
    publishNumbers(numbers);
    expect(send.mock.calls).toEqual([[{ t: 'numbers', ...numbers }]]);
  });

  it('sans destinataire, ou si l’envoi échoue : aucune erreur', () => {
    expect(() => publishNumbers(numbers)).not.toThrow();
    onPublish(() => {
      throw new Error('liaison fermée');
    });
    expect(() => publishNumbers(numbers)).not.toThrow();
  });
});

describe('partie en préparation', () => {
  let all: unknown[];
  const flush = () => Promise.resolve();
  const setups = () => all.filter((m) => (m as { t: string }).t === 'setup');

  beforeEach(() => {
    navigate('home');
    saveGameKind('cricket');
    all = [];
    onPublish((message) => void all.push(message));
  });

  it('à l’ouverture : après l’état sans partie, qui l’effacerait', async () => {
    navigate('setup');
    await flush();
    expect(all).toMatchObject([
      { t: 'state', game: null },
      { t: 'setup', kind: 'cricket', options: ['Standard', 'Numéros classiques'], players: ['', ''] },
    ]);
  });

  it('suit le jeu, les réglages, le nombre de joueurs, les noms et l’ordre au sort', async () => {
    navigate('setup');
    const last = async () => {
      await flush();
      const { kind, options, players } = setups().at(-1) as { kind: string; options: string[]; players: string[] };
      return [kind, ...options, players.join('/')];
    };
    click('[data-kind="x01"]');
    expect(await last()).toEqual(['x01', 'Départ 501', 'Sortie double', '/']);
    click('.double-out');
    expect(await last()).toEqual(['x01', 'Départ 501', 'Sans double', '/']);
    click('[data-preset="custom"]');
    expect(await last()).toEqual(['x01', 'Départ à choisir', 'Sans double', '/']);
    click('[data-kind="killer"]');
    click('[data-count="3"]');
    click('[data-hits="doubles"]');
    const input = document.querySelector<HTMLInputElement>('.player-name')!;
    input.value = ' Léa';
    input.dispatchEvent(new Event('input'));
    expect(await last()).toEqual(['killer', '5 vies', 'Doubles seulement', 'Léa//']);
    click('.random-order');
    expect(await last()).toEqual(['killer', '5 vies', 'Doubles seulement', 'Ordre au sort', 'Léa//']);
    click('[data-move="down"][data-index="0"]');
    expect((await last()).at(-1)).toBe('/Léa/');
  });

  it('modifiée juste avant un tirage : n’arrive pas après lui', async () => {
    navigate('setup');
    await flush();
    all = [];
    click('[data-kind="killer"]');
    publishDraw({ players: ['Léa', 'Tom'], order: [1, 0], phase: 'reveal' });
    await flush();
    expect(all).toMatchObject([{ t: 'draw' }]);
  });

  it('plus rien une fois l’écran quitté', async () => {
    navigate('setup');
    navigate('home');
    await flush();
    expect(setups()).toEqual([]);
    expect(currentSetup()).toBeNull();
  });
});

describe('sans télé', () => {
  it('aucun destinataire : ni erreur ni lecture de la sauvegarde', () => {
    startCricket();
    onPublish(null);
    const read = vi.spyOn(Storage.prototype, 'getItem');
    publishGame(true);
    click('button.cell[data-player="0"][data-target="20"]');
    click('#undo');
    expect(read).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('un envoi qui échoue ne gêne pas la saisie', () => {
    startCricket();
    onPublish(() => {
      throw new Error('liaison fermée');
    });
    const cell = app.querySelector<HTMLButtonElement>('button.cell[data-player="0"][data-target="20"]')!;
    cell.click();
    expect(cell.textContent).toBe('/');
    expect(() => navigate('home')).not.toThrow();
  });
});
