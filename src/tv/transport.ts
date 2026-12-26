import type { DataConnection, PeerOptions } from 'peerjs';
import peerUrl from 'peerjs/dist/peerjs.min.js?url';

/** Canal ouvert entre le téléphone et la télé ; les messages arrivent dans l'ordre. */
export interface Channel {
  /** Lève une exception si le canal n'est plus ouvert. */
  send(data: unknown): void;
  /** Ferme le canal après l'envoi des messages en attente ; plus aucun rappel ensuite. */
  close(): void;
  onData(cb: (data: unknown) => void): void;
  /** L'autre côté a fermé, ou la liaison est rompue. Une mise en veille n'est pas signalée. */
  onClose(cb: () => void): void;
}

/**
 * - `code-taken` : le service croit ce code déjà utilisé par une télé ;
 * - `not-found` : aucune télé joignable avec ce code ;
 * - `network` : service injoignable, ou PeerJS impossible à charger.
 */
export type TransportError = 'code-taken' | 'not-found' | 'network';

/**
 * Mise en relation par un code. Chaque appel vaut une seule tentative : après
 * une erreur, appeler la fonction renvoyée puis recommencer. Cette fonction
 * arrête la tentative (ou l'écoute) sans fermer les canaux déjà ouverts, et
 * plus aucun rappel n'a lieu ensuite.
 */
export interface Transport {
  /** Côté télé : attend des téléphones sur `code`. */
  host(code: string, on: { ready(): void; channel(c: Channel): void; error(e: TransportError): void }): () => void;
  /** Côté téléphone : joint la télé qui affiche `code`. */
  connect(code: string, on: { open(c: Channel): void; error(e: TransportError): void }): () => void;
}

/** Préfixe des identifiants, le service étant partagé avec d'autres applications. */
const ID_PREFIX = 'flechettator-tv-';
/** Ni STUN ni TURN : liaison directe, sur le même réseau seulement. */
const OPTIONS: PeerOptions = { config: { iceServers: [] } };
/** Délai laissé aux derniers messages avant de couper un canal que l'on ferme (ms). */
const FLUSH_MS = 1000;
/**
 * Jeton de la page auprès du service : il lui permet de reprendre son propre
 * code après une coupure, au lieu de le trouver occupé.
 */
const hostToken = Math.random().toString(36).slice(2);

let failedLoads = 0;

/**
 * Charge PeerJS à la demande. Chrome garde l'échec d'un `import()` jusqu'au
 * rechargement de la page : après un échec (téléphone hors ligne), l'adresse
 * change pour que la tentative suivante interroge vraiment le réseau. D'où la
 * version « navigateur » de PeerJS, à l'adresse connue, qui se range dans
 * `window.peerjs`.
 */
async function loadPeer(): Promise<typeof import('peerjs')> {
  try {
    await import(/* @vite-ignore */ failedLoads > 0 ? `${peerUrl}?${failedLoads}` : peerUrl);
  } catch (error) {
    failedLoads++;
    throw error;
  }
  return (window as unknown as { peerjs: typeof import('peerjs') }).peerjs;
}

/** `release` est appelée une fois le canal fermé, quel que soit le côté. */
function toChannel(conn: DataConnection, release: () => void): Channel {
  let closed = false;
  conn.on('close', release);
  return {
    send(data) {
      if (closed || !conn.open) throw new Error('Canal fermé');
      void conn.send(data);
    },
    close() {
      if (closed) return;
      closed = true;
      // Fermer tout de suite perdrait les messages en attente : l'autre côté
      // ferme en recevant la demande ; s'il ne répond plus, on coupe.
      if (conn.open) conn.close({ flush: true });
      setTimeout(() => conn.close(), FLUSH_MS);
    },
    onData(cb) {
      conn.on('data', (data) => {
        if (!closed) cb(data);
      });
    },
    onClose(cb) {
      conn.on('close', () => {
        if (!closed) cb();
      });
    },
  };
}

/** Transport réel, par le service gratuit de PeerJS ; la bibliothèque n'est chargée qu'au premier appel. */
export const peerTransport: Transport = {
  host(code, on) {
    let stopped = false;
    let release = (): void => {};
    const fail = (error: TransportError): void => {
      if (!stopped) on.error(error);
    };
    loadPeer().then(
      ({ Peer }) => {
        if (stopped) return;
        const peer = new Peer(ID_PREFIX + code, { ...OPTIONS, token: hostToken });
        const channels = new Set<DataConnection>();
        release = () => {
          if (channels.size === 0) peer.destroy();
          else peer.disconnect();
        };
        peer.on('open', () => {
          if (!stopped) on.ready();
        });
        peer.on('connection', (conn) => {
          conn.on('open', () => {
            if (stopped) return conn.close();
            channels.add(conn);
            const channel = toChannel(conn, () => {
              channels.delete(conn);
              if (stopped) release();
            });
            on.channel(channel);
          });
        });
        peer.on('error', ({ type }) => {
          // Ces deux erreurs concernent un téléphone, pas la télé.
          if (type === 'peer-unavailable' || type === 'webrtc') return;
          fail(type === 'unavailable-id' ? 'code-taken' : 'network');
        });
      },
      () => fail('network'),
    );
    return () => {
      stopped = true;
      release();
    };
  },

  connect(code, on) {
    /** Tentative finie : canal ouvert, échec ou abandon. */
    let done = false;
    let release = (): void => {};
    const fail = (error: TransportError): void => {
      if (!done) on.error(error);
    };
    loadPeer().then(
      ({ Peer }) => {
        if (done) return;
        const peer = new Peer(OPTIONS);
        release = () => peer.destroy();
        peer.on('open', () => {
          const conn = peer.connect(ID_PREFIX + code, { reliable: true });
          conn.on('open', () => {
            if (done) return;
            done = true;
            on.open(toChannel(conn, () => peer.destroy()));
          });
          // Télé connue du service, mais injoignable directement.
          conn.on('error', () => fail('not-found'));
        });
        peer.on('error', ({ type }) => fail(type === 'peer-unavailable' ? 'not-found' : 'network'));
      },
      () => fail('network'),
    );
    return () => {
      if (done) return;
      done = true;
      release();
    };
  },
};
