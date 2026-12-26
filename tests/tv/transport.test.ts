import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { peerTransport, type Channel } from '../../src/tv/transport';

// Module chargé à la place de PeerJS : il appelle `loadFakePeer` à chaque
// adresse nouvelle. Le `//` final neutralise le « ?1 » ajouté après un échec.
vi.mock('peerjs/dist/peerjs.min.js?url', () => ({
  default: 'data:text/javascript,globalThis.loadFakePeer(import.meta.url)//',
}));

/** Émetteur d'événements minimal, comme ceux de PeerJS. */
class Emitter {
  private listeners: [string, (value?: unknown) => void][] = [];
  on(event: string, cb: (value?: unknown) => void): void {
    this.listeners.push([event, cb]);
  }
  emit(event: string, value?: unknown): void {
    for (const [name, cb] of [...this.listeners]) if (name === event) cb(value);
  }
}

class FakeConnection extends Emitter {
  open = true;
  send = vi.fn();
  /** Comme PeerJS : `flush` attend l'autre côté, sinon la coupure est immédiate. */
  close = vi.fn((options?: { flush?: boolean }) => {
    if (options?.flush || !this.open) return;
    this.open = false;
    this.emit('close');
  });
}

class FakePeer extends Emitter {
  static last: FakePeer;
  conn = new FakeConnection();
  destroy = vi.fn();
  constructor() {
    super();
    FakePeer.last = this;
  }
  connect(): FakeConnection {
    return this.conn;
  }
}

/** Adresses auxquelles PeerJS a été demandé. */
const loads: string[] = [];
let failNextLoad = false;

beforeEach(() => {
  vi.stubGlobal('loadFakePeer', (url: string) => {
    loads.push(url);
    if (failNextLoad) throw new Error('hors ligne');
    vi.stubGlobal('peerjs', { Peer: FakePeer });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// En premier : un module chargé avec succès ne l'est plus jamais ensuite.
it('chargement échoué : nouvelle adresse à la tentative suivante', async () => {
  failNextLoad = true;
  const error = vi.fn();
  peerTransport.connect('482915', { open: vi.fn(), error });
  await vi.waitFor(() => expect(error).toHaveBeenCalledWith('network'));
  failNextLoad = false;
  const { conn } = await connect();
  expect(conn.open).toBe(true);
  expect(loads).toHaveLength(2);
  expect(loads[1]).toBe(`${loads[0]}?1`);
});

/** Canal ouvert côté téléphone, et la connexion PeerJS qu'il enveloppe. */
async function connect(): Promise<{ channel: Channel; conn: FakeConnection; peer: FakePeer }> {
  const before = FakePeer.last;
  const open = vi.fn<(c: Channel) => void>();
  peerTransport.connect('482915', { open, error: vi.fn() });
  await vi.waitFor(() => expect(FakePeer.last).not.toBe(before));
  const peer = FakePeer.last;
  peer.emit('open');
  peer.conn.emit('open');
  return { channel: open.mock.calls[0][0], conn: peer.conn, peer };
}

describe('canal', () => {
  it('transmet les messages et la fermeture par l’autre côté', async () => {
    const { channel, conn, peer } = await connect();
    const [onData, onClose] = [vi.fn(), vi.fn()];
    channel.onData(onData);
    channel.onClose(onClose);
    channel.send({ t: 'ping' });
    expect(conn.send).toHaveBeenCalledWith({ t: 'ping' });
    conn.emit('data', { t: 'pong' });
    expect(onData).toHaveBeenCalledWith({ t: 'pong' });
    conn.close();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(peer.destroy).toHaveBeenCalledTimes(1);
  });

  it('envoi refusé si la connexion n’est plus ouverte', async () => {
    const { channel, conn } = await connect();
    conn.open = false;
    expect(() => channel.send({ t: 'ping' })).toThrow();
    expect(conn.send).not.toHaveBeenCalled();
  });

  it('close : laisse partir les messages, puis coupe, sans plus aucun rappel', async () => {
    const { channel, conn, peer } = await connect();
    vi.useFakeTimers();
    const [onData, onClose] = [vi.fn(), vi.fn()];
    channel.onData(onData);
    channel.onClose(onClose);
    channel.close();
    channel.close();
    expect(conn.close.mock.calls).toEqual([[{ flush: true }]]);
    expect(() => channel.send({ t: 'ping' })).toThrow();
    conn.emit('data', { t: 'pong' });
    vi.advanceTimersByTime(999);
    expect(conn.open).toBe(true);
    vi.advanceTimersByTime(1);
    expect(conn.close).toHaveBeenCalledTimes(2);
    expect(conn.open).toBe(false);
    expect(onData).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(peer.destroy).toHaveBeenCalledTimes(1);
  });
});
