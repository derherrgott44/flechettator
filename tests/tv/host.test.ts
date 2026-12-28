import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCHEMA_VERSION, type SavedGame } from '../../src/storage';
import { startTvHost } from '../../src/tv/host';
import { TV_PROTOCOL, type StateMessage } from '../../src/tv/protocol';
import type { LinkState, TvScreen } from '../../src/tv/screens';
import { FakeChannel, FakeTransport } from './fake-transport';

let transport: FakeTransport;
/** Appels faits à l'écran, dans l'ordre. */
let calls: [string, unknown][];
let reload: ReturnType<typeof vi.fn<() => void>>;
let stop: () => void;

const screen: TvScreen = {
  setCode: (code) => void calls.push(['code', code]),
  setLink: (link) => void calls.push(['link', link]),
  show: (message) => void calls.push(['show', message]),
  draw: (message) => void calls.push(['draw', message]),
  numbers: (message) => void calls.push(['numbers', message]),
  setup: (message) => void calls.push(['setup', message]),
};

const GAME: SavedGame = {
  v: SCHEMA_VERSION,
  game: 'x01',
  players: ['Léa', 'Tom'],
  settings: { start: 501, doubleIn: false, doubleOut: true },
  log: [{ kind: 'volley', total: 100 }],
};

function state(game: SavedGame | null = GAME, live = false, v = TV_PROTOCOL): StateMessage {
  return { t: 'state', v, game, live };
}

function last(kind: string): unknown {
  return calls.filter(([k]) => k === kind).at(-1)?.[1];
}
const link = (): LinkState => (last('link') as LinkState | undefined) ?? 'waiting';
const host = () => transport.hosts.at(-1)!;

function start(): void {
  stop?.();
  calls = [];
  transport = new FakeTransport();
  stop = startTvHost(screen, transport, reload);
}

/** Relie un téléphone, qui envoie aussitôt son état. */
function linkPhone(message = state()): FakeChannel {
  const channel = new FakeChannel();
  host().on.channel(channel);
  channel.receive(message);
  return channel;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  reload = vi.fn<() => void>();
  start();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe('code de la télé', () => {
  it('créé une fois, affiché, puis relu', () => {
    const { code } = host();
    expect(code).toMatch(/^[0-9]{6}$/);
    expect(last('code')).toBe(code);
    start();
    expect(host().code).toBe(code);
    expect(last('code')).toBe(code);
  });

  it('code enregistré illisible : remplacé', () => {
    localStorage.setItem('flechettator.tvHostCode', '"12"');
    start();
    expect(host().code).toMatch(/^[0-9]{6}$/);
  });

  it('occupé : même code toutes les 3 s, remplacé au bout de 90 s', () => {
    const { code } = host();
    for (let s = 0; s < 90; s += 3) {
      expect(host().code).toBe(code);
      const before = transport.hosts.length;
      host().on.error('code-taken');
      expect(transport.hosts[before - 1].stopped).toBe(true);
      vi.advanceTimersByTime(2999);
      expect(transport.hosts).toHaveLength(before);
      vi.advanceTimersByTime(1);
      expect(transport.hosts).toHaveLength(before + 1);
    }
    expect(host().code).toBe(code);
    host().on.error('code-taken');
    expect(host().code).not.toBe(code);
    expect(last('code')).toBe(host().code);
    expect(link()).toBe('waiting');
    const next = host().code;
    start();
    expect(host().code).toBe(next);
  });

  it('une occupation interrompue repart de zéro', () => {
    const { code } = host();
    const taken = (times: number): void => {
      for (let i = 0; i < times; i++) {
        host().on.error('code-taken');
        vi.advanceTimersByTime(3000);
      }
    };
    taken(20);
    host().on.ready();
    host().on.error('network');
    vi.advanceTimersByTime(5000);
    taken(20);
    expect(host().code).toBe(code);
  });

  it('jamais remplacé tant qu’un téléphone répond', () => {
    const { code } = host();
    const phone = linkPhone();
    for (let s = 0; s < 120; s += 3) {
      host().on.error('code-taken');
      phone.receive({ t: 'ping' });
      vi.advanceTimersByTime(3000);
    }
    expect(host().code).toBe(code);
    expect(link()).toBe('connected');
  });
});

describe('téléphone', () => {
  it('hello à la connexion, puis liaison annoncée avant l’état', () => {
    const phone = new FakeChannel();
    host().on.channel(phone);
    expect(phone.sent).toEqual([{ t: 'hello', v: TV_PROTOCOL }]);
    expect(link()).toBe('waiting');
    calls = [];
    phone.receive(state(GAME, true));
    expect(calls).toEqual([['link', 'connected'], ['show', state(GAME, true)]]);
  });

  it('répond aux pings ; ignore un message invalide', () => {
    const phone = linkPhone();
    calls = [];
    phone.receive({ t: 'ping' });
    expect(phone.sent.at(-1)).toEqual({ t: 'pong' });
    phone.receive({ t: 'inconnu' });
    phone.receive(null);
    expect(calls).toEqual([]);
  });

  it('second téléphone : le premier reçoit « replaced », puis son canal est fermé', () => {
    const first = linkPhone();
    const closing = vi.spyOn(first, 'close').mockImplementation(() => {
      expect(first.sent.at(-1)).toEqual({ t: 'replaced' });
      first.closed = true;
    });
    const second = linkPhone(state(null));
    expect(closing).toHaveBeenCalledTimes(1);
    expect(second.closed).toBe(false);
    calls = [];
    first.receive(state());
    first.drop();
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(7999);
    expect(calls).toEqual([]);
  });

  it('second téléphone alors que le canal du premier est déjà coupé', () => {
    linkPhone().broken = true;
    linkPhone(state(null));
    expect(link()).toBe('connected');
    expect(last('show')).toEqual(state(null));
  });

  it('8 s de silence → perdu ; un message suffit à revenir', () => {
    host().on.ready();
    const phone = linkPhone();
    vi.advanceTimersByTime(7000);
    phone.receive({ t: 'ping' });
    vi.advanceTimersByTime(7999);
    expect(link()).toBe('connected');
    vi.advanceTimersByTime(1);
    expect(link()).toBe('lost');
    phone.receive({ t: 'ping' });
    expect(link()).toBe('connected');
  });

  it('téléphone relié de nouveau : état à jour', () => {
    linkPhone().drop();
    expect(link()).toBe('lost');
    linkPhone(state(null));
    expect(link()).toBe('connected');
    expect(last('show')).toEqual(state(null));
  });

  it('canal ouvert mais muet : jamais annoncé comme relié', () => {
    const phone = new FakeChannel();
    host().on.channel(phone);
    phone.receive({ t: 'ping' });
    vi.advanceTimersByTime(8000);
    expect(calls.filter(([k, v]) => k === 'link' && v === 'connected')).toEqual([]);
  });
});

describe('tirage au sort', () => {
  const draw = { t: 'draw', players: ['Léa', 'Tom'], order: [1, 0], phase: 'shuffle' };

  it('transmis à l’écran ; refusé s’il est invalide', () => {
    const phone = linkPhone(state(null));
    calls = [];
    phone.receive(draw);
    phone.receive({ ...draw, order: [1, 1] });
    expect(calls).toEqual([['draw', draw]]);
  });

  it('reçu après un silence : liaison rétablie avant le tirage', () => {
    const phone = linkPhone(state(null));
    vi.advanceTimersByTime(8000);
    calls = [];
    phone.receive(draw);
    expect(calls).toEqual([['link', 'connected'], ['draw', draw]]);
  });

  it('ignoré d’un téléphone d’une autre version, ou qui n’a pas encore envoyé d’état', () => {
    const phone = new FakeChannel();
    host().on.channel(phone);
    phone.receive(draw);
    expect(last('draw')).toBeUndefined();
    phone.receive(state(null, false, 99));
    start(); // page rechargée
    linkPhone(state(null, false, 99)).receive(draw);
    expect(last('draw')).toBeUndefined();
    expect(link()).toBe('outdated');
  });
});

describe('numéros du Killer', () => {
  const numbers = { t: 'numbers', players: ['Léa', 'Tom'], numbers: [8, 15], settings: { lives: 5, doublesOnly: false } };

  it('transmis à l’écran ; refusés s’ils sont invalides', () => {
    const phone = linkPhone(state(null));
    calls = [];
    phone.receive(numbers);
    phone.receive({ ...numbers, numbers: [8, 8] });
    expect(calls).toEqual([['numbers', numbers]]);
  });

  it('reçus après un silence : liaison rétablie avant les numéros', () => {
    const phone = linkPhone(state(null));
    vi.advanceTimersByTime(8000);
    calls = [];
    phone.receive(numbers);
    expect(calls).toEqual([['link', 'connected'], ['numbers', numbers]]);
  });

  it('ignorés d’un téléphone d’une autre version, ou qui n’a pas encore envoyé d’état', () => {
    const phone = new FakeChannel();
    host().on.channel(phone);
    phone.receive(numbers);
    phone.receive(state(null, false, 99));
    start(); // page rechargée
    linkPhone(state(null, false, 99)).receive(numbers);
    expect(last('numbers')).toBeUndefined();
    expect(link()).toBe('outdated');
  });
});

describe('partie en préparation', () => {
  const setup = { t: 'setup', kind: 'killer', options: ['5 vies'], players: ['Léa', ''] };

  it('transmise à l’écran ; refusée si elle est invalide ou d’un téléphone d’une autre version', () => {
    const phone = linkPhone(state(null));
    calls = [];
    phone.receive(setup);
    phone.receive({ ...setup, kind: 'belote' });
    expect(calls).toEqual([['setup', setup]]);
    start();
    linkPhone(state(null, false, 99)).receive(setup);
    expect(last('setup')).toBeUndefined();
  });
});

describe('service de mise en relation', () => {
  it('injoignable → « offline », nouvelle tentative, puis retour au code', () => {
    host().on.error('network');
    expect(link()).toBe('offline');
    expect(transport.hosts[0].stopped).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(transport.hosts).toHaveLength(2);
    expect(link()).toBe('offline');
    host().on.ready();
    expect(link()).toBe('waiting');
  });

  it('nouvelle tentative aussitôt au retour du réseau, une seule', () => {
    host().on.error('network');
    window.dispatchEvent(new Event('online'));
    expect(transport.hosts).toHaveLength(2);
    window.dispatchEvent(new Event('online'));
    vi.advanceTimersByTime(5000);
    expect(transport.hosts).toHaveLength(2);
  });

  it('sans réponse au bout de 10 s : comme injoignable', () => {
    vi.advanceTimersByTime(10_000);
    expect(link()).toBe('offline');
    vi.advanceTimersByTime(5000);
    expect(transport.hosts).toHaveLength(2);
  });

  it('perdu pendant une partie : le canal reste, rien ne change à l’écran', () => {
    host().on.ready();
    const phone = linkPhone();
    calls = [];
    host().on.error('network');
    expect(phone.closed).toBe(false);
    vi.advanceTimersByTime(5000);
    expect(transport.hosts).toHaveLength(2);
    phone.receive(state(null));
    expect(calls).toEqual([['show', state(null)]]);
    // Le téléphone se tait à son tour : là, l'absence de service est annoncée.
    vi.advanceTimersByTime(8000);
    expect(link()).toBe('offline');
    host().on.ready();
    expect(link()).toBe('lost');
  });
});

describe('versions', () => {
  it('différente : un seul rechargement, puis « outdated »', () => {
    linkPhone(state(null, false, 99));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(last('show')).toBeUndefined();
    start(); // page rechargée
    const phone = linkPhone(state(null, false, 99));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(link()).toBe('outdated');
    phone.receive({ t: 'ping' });
    expect(link()).toBe('outdated');
  });

  it('téléphone resté en version 1 : un seul rechargement, puis « outdated »', () => {
    const old = { t: 'state', v: 1, game: { ...GAME, v: 4 }, live: true };
    const connect = (): void => {
      const phone = new FakeChannel();
      host().on.channel(phone);
      phone.receive(old);
    };
    connect();
    expect(reload).toHaveBeenCalledTimes(1);
    start(); // page rechargée
    connect();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(link()).toBe('outdated');
    expect(last('show')).toBeUndefined();
  });

  it('une version égale réarme le rechargement', () => {
    linkPhone(state(null, false, 99));
    start();
    linkPhone();
    expect(link()).toBe('connected');
    linkPhone(state(null, false, 99));
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('sessionStorage inaccessible : pas de rechargement en boucle', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqué');
    });
    linkPhone(state(null, false, 99));
    vi.restoreAllMocks();
    expect(link()).toBe('outdated');
  });
});
