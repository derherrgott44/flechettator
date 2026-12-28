import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadTvCode, saveTvCode, saveX01Game } from '../../src/storage';
import { initTvLink, onTvStatus, setTv, tvStatus, type TvStatus } from '../../src/tv/link';
import { TV_PROTOCOL } from '../../src/tv/protocol';
import { publishDraw, publishGame } from '../../src/tv/publish';
import { navigate } from '../../src/ui/router';
import { FakeChannel, FakeTransport } from './fake-transport';

const CODE = '482915';

let transport: FakeTransport;
let visibility: DocumentVisibilityState;

const attempt = () => transport.connects.at(-1)!;

/** Démarre l'application avec la télé `code` enregistrée (aucune si null). */
function start(code: string | null = CODE): void {
  saveTvCode(code);
  initTvLink(transport);
}

/** La télé répond à la tentative en cours. */
function open(): FakeChannel {
  const channel = new FakeChannel();
  attempt().on.open(channel);
  return channel;
}

function show(state: DocumentVisibilityState): void {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

beforeEach(() => {
  // Hors période de Noël, quel que soit le jour où tournent les tests.
  vi.useFakeTimers({ now: new Date(2026, 5, 1) });
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  transport = new FakeTransport();
  navigate('home');
});

afterEach(() => {
  setTv(null);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('télé reliée pendant la préparation : l’état, puis la préparation', () => {
  start();
  navigate('setup');
  expect(open().sent).toMatchObject([{ t: 'state', game: null }, { t: 'setup', players: ['', ''] }]);
});

describe('sans télé enregistrée', () => {
  it('le transport ne sert jamais', () => {
    start(null);
    show('hidden');
    show('visible');
    window.dispatchEvent(new Event('online'));
    vi.advanceTimersByTime(60_000);
    expect(transport.connects).toEqual([]);
    expect(tvStatus()).toBe('none');
  });

  it('code enregistré illisible : ignoré', () => {
    start('12');
    expect(transport.connects).toEqual([]);
    expect(tvStatus()).toBe('none');
  });
});

describe('liaison', () => {
  it('au démarrage : tentative, puis état complet sans `live`', () => {
    saveX01Game({ players: ['Léa'], settings: { start: 501, doubleIn: false, doubleOut: true }, log: [] });
    navigate('game');
    start();
    expect(attempt().code).toBe(CODE);
    expect(tvStatus()).toBe('connecting');
    const tv = open();
    expect(tvStatus()).toBe('connected');
    expect(tv.sent).toHaveLength(1);
    expect(tv.sent[0]).toMatchObject({ t: 'state', v: TV_PROTOCOL, live: false, game: { players: ['Léa'] } });
    publishGame(true);
    expect(tv.sent[1]).toMatchObject({ t: 'state', live: true });
    navigate('home');
    expect(tv.sent[2]).toEqual({ t: 'state', v: TV_PROTOCOL, live: false, game: null, noel: false });
  });

  it('ping toutes les 3 s ; perdue après 8 s de silence', () => {
    start();
    const tv = open();
    vi.advanceTimersByTime(3000);
    expect(tv.sent.at(-1)).toEqual({ t: 'ping' });
    tv.receive({ t: 'pong' });
    vi.advanceTimersByTime(7999);
    expect(tvStatus()).toBe('connected');
    vi.advanceTimersByTime(1);
    expect(tvStatus()).toBe('connecting');
    expect(tv.closed).toBe(true);
    const count = tv.sent.length;
    publishGame(true);
    vi.advanceTimersByTime(1999);
    expect(tv.sent).toHaveLength(count);
    expect(transport.connects).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(transport.connects).toHaveLength(2);
  });

  it('canal fermé par la télé, ou envoi impossible : nouvelle tentative', () => {
    start();
    open().drop();
    expect(tvStatus()).toBe('connecting');
    vi.advanceTimersByTime(2000);
    const tv = open();
    expect(tvStatus()).toBe('connected');
    tv.broken = true;
    expect(() => publishGame(true)).not.toThrow();
    expect(tvStatus()).toBe('connecting');
    vi.advanceTimersByTime(2000);
    expect(transport.connects).toHaveLength(3);
  });

  it('tirage au sort transmis ; coupure puis reconnexion : l’état, pas le tirage', () => {
    start();
    const tv = open();
    const draw = { players: ['Léa', 'Tom'], order: [1, 0], phase: 'shuffle' as const };
    publishDraw(draw);
    expect(tv.sent.at(-1)).toEqual({ t: 'draw', ...draw });
    tv.broken = true;
    expect(() => publishDraw({ ...draw, phase: 'reveal' })).not.toThrow();
    expect(tvStatus()).toBe('connecting');
    vi.advanceTimersByTime(2000);
    expect(open().sent).toEqual([{ t: 'state', v: TV_PROTOCOL, live: false, game: null, noel: false }]);
  });

  it('version de la télé différente : rien de particulier', () => {
    start();
    open().receive({ t: 'hello', v: 99 });
    expect(tvStatus()).toBe('connected');
  });
});

describe('tentatives', () => {
  it('après 2, 5, 10 puis 30 s ; les délais repartent après une liaison', () => {
    start();
    for (const seconds of [2, 5, 10, 30, 30]) {
      const count = transport.connects.length;
      attempt().on.error('not-found');
      vi.advanceTimersByTime(seconds * 1000 - 1);
      expect(transport.connects).toHaveLength(count);
      vi.advanceTimersByTime(1);
      expect(transport.connects).toHaveLength(count + 1);
    }
    open().drop();
    const count = transport.connects.length;
    vi.advanceTimersByTime(2000);
    expect(transport.connects).toHaveLength(count + 1);
  });

  it.each([
    ['retour au premier plan', () => show('visible')],
    ['retour du réseau', () => window.dispatchEvent(new Event('online'))],
  ])('%s : tentative immédiate, une seule', (_, wake) => {
    start();
    attempt().on.error('network');
    wake();
    expect(transport.connects).toHaveLength(2);
    vi.advanceTimersByTime(2000);
    expect(transport.connects).toHaveLength(2);
  });

  it('passage en arrière-plan : aucune tentative de plus', () => {
    start();
    attempt().on.error('network');
    show('hidden');
    expect(transport.connects).toHaveLength(1);
  });

  it('réveil du téléphone : ancien canal fermé et ignoré avant d’en ouvrir un autre', () => {
    start();
    const old = open();
    show('hidden');
    // Téléphone endormi : le temps passe, les minuteries non.
    vi.setSystemTime(Date.now() + 60_000);
    show('visible');
    expect(old.closed).toBe(true);
    expect(transport.connects).toHaveLength(2);
    old.receive({ t: 'replaced' });
    old.drop();
    expect(tvStatus()).toBe('connecting');
    open();
    expect(tvStatus()).toBe('connected');
  });

  it('bref passage en arrière-plan : canal gardé', () => {
    start();
    const tv = open();
    show('hidden');
    vi.advanceTimersByTime(2000);
    show('visible');
    expect(transport.connects).toHaveLength(1);
    expect(tv.closed).toBe(false);
  });

  it('sans réponse au bout de 10 s : tentative abandonnée puis reprise', () => {
    start();
    const first = attempt();
    vi.advanceTimersByTime(10_000);
    expect(first.stopped).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(transport.connects).toHaveLength(2);
    // Réponse tardive de la tentative abandonnée : refusée.
    const late = new FakeChannel();
    first.on.open(late);
    expect(late.closed).toBe(true);
    first.on.error('network');
    expect(tvStatus()).toBe('connecting');
  });

  it('PeerJS impossible à charger : aucun message, nouvelle tentative', () => {
    start();
    setTv(CODE);
    attempt().on.error('network');
    expect(tvStatus()).toBe('connecting');
    vi.advanceTimersByTime(2000);
    expect(transport.connects).toHaveLength(3);
  });
});

describe('télé introuvable', () => {
  it('tentative automatique : reste « connecting »', () => {
    start();
    attempt().on.error('not-found');
    expect(tvStatus()).toBe('connecting');
  });

  it('demande de l’utilisateur : signalée, tentatives poursuivies en silence', () => {
    start(null);
    const seen: TvStatus[] = [];
    const stop = onTvStatus((s) => seen.push(s));
    setTv(CODE);
    expect(loadTvCode()).toBe(CODE);
    attempt().on.error('not-found');
    vi.advanceTimersByTime(2000);
    attempt().on.error('not-found');
    vi.advanceTimersByTime(5000);
    expect(transport.connects).toHaveLength(3);
    open();
    expect(seen).toEqual(['connecting', 'not-found', 'connected']);
    stop();
    setTv(null);
    expect(seen).toHaveLength(3);
  });
});

describe('autre téléphone', () => {
  it('« replaced » : plus aucune tentative avant un geste', () => {
    start();
    const tv = open();
    tv.receive({ t: 'replaced' });
    tv.drop();
    expect(tvStatus()).toBe('replaced');
    show('hidden');
    show('visible');
    window.dispatchEvent(new Event('online'));
    publishGame(true);
    vi.advanceTimersByTime(120_000);
    expect(transport.connects).toHaveLength(1);
    setTv(CODE);
    expect(transport.connects).toHaveLength(2);
    expect(tvStatus()).toBe('connecting');
  });

  it('« replaced » puis application relancée : tentative', () => {
    start();
    open().receive({ t: 'replaced' });
    initTvLink(transport);
    expect(transport.connects).toHaveLength(2);
  });
});

describe('changer ou oublier', () => {
  it('oublier : canal fermé, code effacé, plus de tentative', () => {
    start();
    const tv = open();
    setTv(null);
    expect(tv.closed).toBe(true);
    expect(loadTvCode()).toBeNull();
    expect(tvStatus()).toBe('none');
    vi.advanceTimersByTime(60_000);
    expect(transport.connects).toHaveLength(1);
  });

  it('oublier pendant une tentative : abandonnée', () => {
    start();
    setTv(null);
    expect(attempt().stopped).toBe(true);
  });

  it('changer : ancien canal fermé, nouvelle télé demandée', () => {
    start();
    const tv = open();
    setTv('111222');
    expect(tv.closed).toBe(true);
    expect(attempt().code).toBe('111222');
    expect(loadTvCode()).toBe('111222');
  });
});
