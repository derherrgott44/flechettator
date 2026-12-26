import type { Channel, Transport } from '../../src/tv/transport';

/** Faux canal : garde les messages envoyés et laisse le test jouer l'autre côté. */
export class FakeChannel implements Channel {
  sent: unknown[] = [];
  closed = false;
  /** Fait échouer les envois, comme un canal coupé sans prévenir. */
  broken = false;
  private dataListener: (data: unknown) => void = () => {};
  private closeListener: () => void = () => {};

  send(data: unknown): void {
    if (this.broken || this.closed) throw new Error('canal fermé');
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
  onData(cb: (data: unknown) => void): void {
    this.dataListener = cb;
  }
  onClose(cb: () => void): void {
    this.closeListener = cb;
  }
  /** L'autre côté envoie `data`. */
  receive(data: unknown): void {
    this.dataListener(data);
  }
  /** L'autre côté ferme le canal. */
  drop(): void {
    this.closed = true;
    this.closeListener();
  }
}

type HostEvents = Parameters<Transport['host']>[1];
type ConnectEvents = Parameters<Transport['connect']>[1];

/** Demande reçue par le faux transport ; `on` permet d'y répondre. */
export interface Call<E> {
  code: string;
  on: E;
  stopped: boolean;
}

/** Faux transport : note chaque demande, sans jamais répondre de lui-même. */
export class FakeTransport implements Transport {
  hosts: Call<HostEvents>[] = [];
  connects: Call<ConnectEvents>[] = [];

  host(code: string, on: HostEvents): () => void {
    const call = { code, on, stopped: false };
    this.hosts.push(call);
    return () => void (call.stopped = true);
  }
  connect(code: string, on: ConnectEvents): () => void {
    const call = { code, on, stopped: false };
    this.connects.push(call);
    return () => void (call.stopped = true);
  }
}
