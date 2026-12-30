import { describe, expect, it } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import { SCHEMA_VERSION, type SavedCricket, type SavedKiller, type SavedX01 } from '../../src/storage';
import { TV_PROTOCOL, isTvCode, parsePhoneMessage, parseTvMessage } from '../../src/tv/protocol';

const X01: SavedX01 = {
  v: SCHEMA_VERSION,
  game: 'x01',
  players: ['Léa', 'Tom'],
  settings: { start: 501, doubleIn: false, doubleOut: true },
  log: [{ kind: 'volley', total: 100 }],
};
const CRICKET: SavedCricket = {
  v: SCHEMA_VERSION,
  game: 'cricket',
  players: ['Léa', 'Tom'],
  log: [{ player: 0, target: 20 }],
  numbers: classicNumbers(),
  variant: 'cutthroat',
};
const CLOCK = {
  v: SCHEMA_VERSION,
  game: 'clock',
  players: ['Tom', 'Léa'],
  settings: { fast: true, bull: false, starts: [1, 5] },
  log: [{ kind: 'dart', segment: 1, multiplier: 2 }],
};
const KILLER: SavedKiller = {
  v: SCHEMA_VERSION,
  game: 'killer',
  players: ['Léa', 'Tom'],
  numbers: [8, 15],
  settings: { lives: 5, doublesOnly: false },
  log: [{ kind: 'dart', segment: 8, multiplier: 1 }],
};

/** Message d'état portant `game`, tel que reçu du réseau. */
function state(game: unknown) {
  return { t: 'state', v: TV_PROTOCOL, game, live: true };
}

describe('parsePhoneMessage', () => {
  it('relit un état avec une partie X01, de Cricket, de Killer, d’Horloge ou sans partie', () => {
    for (const game of [X01, CRICKET, KILLER, CLOCK, null]) {
      expect(parsePhoneMessage(JSON.parse(JSON.stringify(state(game))))).toEqual(state(game));
    }
  });

  it('relit un état avec une partie à 6 joueurs', () => {
    const players = ['A', 'B', 'C', 'D', 'E', 'F'];
    for (const game of [{ ...X01, players }, { ...CRICKET, players }, { ...KILLER, players, numbers: [1, 2, 3, 4, 5, 20] }]) {
      expect(parsePhoneMessage(state(game))).toEqual(state(game));
    }
  });

  it.each([true, false])('relit le thème de Noël du téléphone : %s', (noel) => {
    for (const game of [X01, null]) {
      expect(parsePhoneMessage({ ...state(game), noel })).toEqual({ ...state(game), noel });
    }
  });

  it.each([undefined, null, 1, 'true', {}])('thème absent ou invalide : %j ignoré, état accepté', (noel) => {
    for (const game of [X01, null]) {
      const message = parsePhoneMessage({ ...state(game), noel });
      expect(message).toEqual(state(game));
      expect(message).not.toHaveProperty('noel');
    }
  });

  it('relit un ping', () => {
    expect(parsePhoneMessage({ t: 'ping' })).toEqual({ t: 'ping' });
  });

  it.each([
    ['partie connue', state(X01)],
    ['partie de forme inconnue', state({ v: 12, jeu: 'golf', equipes: [] })],
    ['autres champs absents', { t: 'state' }],
  ])('garde lisible un message d’une autre version, sans sa partie : %s', (_, data) => {
    expect(parsePhoneMessage({ ...data, v: 99 })).toEqual({ t: 'state', v: 99, game: null, live: false });
  });

  it('partie à 1 joueur : toujours Standard, comme à la relecture de la sauvegarde', () => {
    const solo = { ...CRICKET, players: ['Léa'] };
    expect(parsePhoneMessage(state(solo))).toEqual(state({ ...solo, variant: 'standard' }));
  });

  it.each([undefined, null, 12, 'state', [], {}, { t: 'inconnu' }, { t: 'hello', v: 1 }])(
    'refuse un non-objet ou un type inconnu : %j',
    (data) => {
      expect(parsePhoneMessage(data)).toBeNull();
    },
  );

  it.each([
    ['version absente', { ...state(X01), v: undefined }],
    ['version non numérique', { ...state(X01), v: '1' }],
    ['`live` absent', { ...state(X01), live: undefined }],
    ['partie absente', state(undefined)],
    ['partie qui n’est pas un objet', state('x01')],
    ['version de la partie absente', state({ ...X01, v: undefined })],
    ['autre version de la partie', state({ ...X01, v: SCHEMA_VERSION + 1 })],
    ['ancienne version de la partie', state({ ...CRICKET, v: SCHEMA_VERSION - 1 })],
    ['jeu inconnu', state({ ...X01, game: 'golf' })],
    ['aucun joueur', state({ ...X01, players: [] })],
    ['joueurs absents', state({ ...X01, players: undefined })],
    ['plus de 6 joueurs', state({ ...X01, players: ['A', 'B', 'C', 'D', 'E', 'F', 'G'] })],
    ['nom qui n’est pas un texte', state({ ...X01, players: ['A', 2] })],
    ['journal qui n’est pas un tableau', state({ ...X01, log: {} })],
    ['réglages X01 invalides', state({ ...X01, settings: { start: 501 } })],
    ['numéros de Cricket invalides', state({ ...CRICKET, numbers: { mode: 'classic' } })],
    ['numéros de Killer invalides', state({ ...KILLER, numbers: [8, 8] })],
    ['réglages de Killer invalides', state({ ...KILLER, settings: { lives: 4, doublesOnly: false } })],
    ['variante de Cricket inconnue', state({ ...CRICKET, variant: 'autre' })],
  ])('refuse un état invalide : %s', (_, data) => {
    expect(parsePhoneMessage(data)).toBeNull();
  });

  it('écarte les entrées du journal qui ne sont pas des objets', () => {
    expect(parsePhoneMessage(state({ ...X01, log: [null, 3, ...X01.log, 'x'] }))).toEqual(state(X01));
  });
});

describe('parsePhoneMessage : tirage au sort', () => {
  const draw = { t: 'draw', players: ['Léa', 'Tom', 'Zoé'], order: [2, 0, 1], phase: 'shuffle' };

  it.each([
    ['mélange à 3 joueurs', draw],
    ['annonce à 2 joueurs', { ...draw, players: ['Léa', 'Tom'], order: [0, 1], phase: 'reveal' }],
    ['6 joueurs, noms de 15 caractères', { ...draw, players: Array(6).fill('W'.repeat(15)), order: [5, 4, 3, 2, 1, 0] }],
  ])('relit : %s', (_, data) => {
    expect(parsePhoneMessage(JSON.parse(JSON.stringify(data)))).toEqual(data);
  });

  it('ne garde que les champs connus', () => {
    expect(parsePhoneMessage({ ...draw, autre: 1 })).toEqual(draw);
  });

  it.each([
    ['joueurs absents', { players: undefined }],
    ['joueurs qui ne sont pas une liste', { players: 'abc' }],
    ['1 joueur', { players: ['Léa'], order: [0] }],
    ['7 joueurs', { players: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], order: [0, 1, 2, 3, 4, 5, 6] }],
    ['nom qui n’est pas un texte', { players: ['Léa', 2, 'Zoé'] }],
    ['nom trop long', { players: ['Léa', 'x'.repeat(16), 'Zoé'] }],
    ['ordre absent', { order: undefined }],
    ['ordre qui n’est pas une liste', { order: '201' }],
    ['ordre trop court', { order: [1, 0] }],
    ['ordre trop long', { order: [0, 1, 2, 2] }],
    ['indice en double', { order: [0, 1, 1] }],
    ['indice hors limites', { order: [0, 1, 3] }],
    ['indice négatif', { order: [0, 1, -1] }],
    ['indice décimal', { order: [0, 1, 1.5] }],
    ['indice en texte', { order: [0, 1, '2'] }],
    ['phase absente', { phase: undefined }],
    ['phase inconnue', { phase: 'fin' }],
  ])('refuse : %s', (_, change) => {
    expect(parsePhoneMessage({ ...draw, ...change })).toBeNull();
  });
});

describe('parsePhoneMessage : numéros du Killer', () => {
  const numbers = {
    t: 'numbers',
    players: ['Léa', 'Tom', 'Zoé'],
    numbers: [8, 15, 20],
    settings: { lives: 3, doublesOnly: true },
  };

  it.each([
    ['3 joueurs', numbers],
    ['2 joueurs', { ...numbers, players: ['Léa', 'Tom'], numbers: [1, 2] }],
    ['6 joueurs, noms de 15 caractères', { ...numbers, players: Array(6).fill('W'.repeat(15)), numbers: [1, 2, 3, 4, 5, 6] }],
  ])('relit : %s', (_, data) => {
    expect(parsePhoneMessage(JSON.parse(JSON.stringify(data)))).toEqual(data);
  });

  it('ne garde que les champs connus', () => {
    const settings = { ...numbers.settings, autre: 1 };
    expect(parsePhoneMessage({ ...numbers, settings, autre: 1 })).toEqual(numbers);
  });

  it.each([
    ['joueurs absents', { players: undefined }],
    ['1 joueur', { players: ['Léa'], numbers: [8] }],
    ['7 joueurs', { players: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], numbers: [1, 2, 3, 4, 5, 6, 7] }],
    ['nom qui n’est pas un texte', { players: ['Léa', 2, 'Zoé'] }],
    ['nom trop long', { players: ['Léa', 'x'.repeat(16), 'Zoé'] }],
    ['numéros absents', { numbers: undefined }],
    ['pas un numéro par joueur', { numbers: [8, 15] }],
    ['numéro en double', { numbers: [8, 15, 8] }],
    ['numéro hors limites', { numbers: [8, 15, 21] }],
    ['réglages absents', { settings: undefined }],
    ['nombre de vies inconnu', { settings: { lives: 4, doublesOnly: true } }],
  ])('refuse : %s', (_, change) => {
    expect(parsePhoneMessage({ ...numbers, ...change })).toBeNull();
  });
});

describe('parsePhoneMessage : partie en préparation', () => {
  const setup = { t: 'setup', kind: 'x01', options: ['Départ 501'], players: ['Léa', ''] };

  it('relit les noms, même vides, sans les champs inconnus', () => {
    expect(parsePhoneMessage({ ...setup, extra: 1 })).toEqual(setup);
    expect(parsePhoneMessage({ ...setup, options: [], players: [''] })).not.toBeNull();
  });

  it.each([
    ['jeu inconnu', { kind: 'belote' }],
    ['réglages absents', { options: undefined }],
    ['trop de réglages', { options: Array(6).fill('a') }],
    ['réglage trop long', { options: ['a'.repeat(41)] }],
    ['aucun joueur', { players: [] }],
    ['7 joueurs', { players: Array(7).fill('') }],
    ['nom trop long', { players: ['a'.repeat(16)] }],
    ['nom qui n’est pas un texte', { players: [3] }],
  ])('refuse : %s', (_, change) => {
    expect(parsePhoneMessage({ ...setup, ...change })).toBeNull();
  });
});

describe('parseTvMessage', () => {
  it('relit les messages de la télé, y compris d’une autre version', () => {
    for (const message of [{ t: 'hello', v: 1 }, { t: 'hello', v: 99 }, { t: 'pong' }, { t: 'replaced' }]) {
      expect(parseTvMessage(message)).toEqual(message);
    }
  });

  it.each([undefined, null, 'pong', [], {}, { t: 'ping' }, { t: 'hello' }, { t: 'hello', v: '1' }])(
    'refuse un message invalide : %j',
    (data) => {
      expect(parseTvMessage(data)).toBeNull();
    },
  );
});

describe('isTvCode', () => {
  it('accepte exactement 6 chiffres', () => {
    expect(isTvCode('482715')).toBe(true);
    expect(isTvCode('000000')).toBe(true);
  });

  it.each(['', '48271', '4827156', '48 715', 'abcdef', '482715\n', ' 482715'])('refuse %j', (code) => {
    expect(isTvCode(code)).toBe(false);
  });
});
