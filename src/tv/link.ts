import { loadTvCode, saveTvCode } from '../storage';
import { SILENCE_MS, isTvCode, parseTvMessage, type PhoneMessage } from './protocol';
import { currentSetup, currentState, onPublish } from './publish';
import { peerTransport, type Channel, type Transport, type TransportError } from './transport';

/**
 * Liaison vue du téléphone : aucune télé enregistrée (`none`), tentatives en
 * cours, reliée, introuvable (réponse à une demande de l'utilisateur, les
 * tentatives continuent) ou prise par un autre téléphone (`replaced`, plus
 * aucune tentative).
 */
export type TvStatus = 'none' | 'connecting' | 'connected' | 'not-found' | 'replaced';

const PING_MS = 3000;
/** Délais entre les tentatives (ms) ; le dernier se répète. */
const RETRY_DELAYS_MS = [2000, 5000, 10_000, 30_000];
/** Une tentative sans réponse est abandonnée au bout de ce délai (ms). */
const ATTEMPT_TIMEOUT_MS = 10_000;

let transport: Transport = peerTransport;
let code: string | null = null;
let status: TvStatus = 'none';
let channel: Channel | null = null;
/** Date du dernier message de la télé ; les minuteries s'arrêtent quand le téléphone dort. */
let lastHeard = 0;
let failures = 0;
/** L'utilisateur attend le résultat de sa demande. */
let asked = false;
/** Numéro de la tentative en cours : une réponse à une tentative précédente est refusée. */
let attemptId = 0;
let stopAttempt: (() => void) | null = null;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let pingTimer: ReturnType<typeof setInterval> | undefined;
let silenceTimer: ReturnType<typeof setTimeout> | undefined;
let followsPage = false;
const listeners = new Set<(s: TvStatus) => void>();

export function tvStatus(): TvStatus {
  return status;
}

/** Appelle `cb` à chaque changement d'état (pas pour l'état du moment) ; renvoie de quoi l'arrêter. */
export function onTvStatus(cb: (s: TvStatus) => void): () => void {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}

function setStatus(next: TvStatus): void {
  if (next === status) return;
  status = next;
  for (const listener of [...listeners]) listener(next);
}

/**
 * Démarre la liaison avec la télé enregistrée, s'il y en a une. À appeler au
 * lancement de l'application. Sans télé, le transport ne sert pas : PeerJS
 * n'est donc jamais chargé.
 */
export function initTvLink(use: Transport = peerTransport): void {
  disconnect();
  transport = use;
  failures = 0;
  asked = false;
  const saved = loadTvCode();
  code = saved && isTvCode(saved) ? saved : null;
  if (!followsPage) {
    followsPage = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') wake();
    });
    window.addEventListener('online', wake);
  }
  setStatus(code ? 'connecting' : 'none');
  if (code) attempt();
}

/**
 * Relie la télé qui affiche `next`, à la demande de l'utilisateur ; null pour
 * oublier la télé. Le code est enregistré aussitôt, même si la télé ne répond
 * pas encore. Relance aussi la liaison prise par un autre téléphone.
 */
export function setTv(next: string | null): void {
  disconnect();
  code = next;
  saveTvCode(next);
  failures = 0;
  asked = next !== null;
  setStatus(next ? 'connecting' : 'none');
  if (next) attempt();
}

/** Abandonne la tentative ou la liaison en cours ; l'ancien canal n'est plus écouté. */
function disconnect(): void {
  attemptId++;
  clearTimeout(retryTimer);
  clearTimeout(silenceTimer);
  clearInterval(pingTimer);
  stopAttempt?.();
  stopAttempt = null;
  onPublish(null);
  const old = channel;
  channel = null;
  old?.close();
}

function attempt(): void {
  // Un canal resté ouvert ferait croire à la télé qu'un autre téléphone arrive.
  disconnect();
  if (!code) return;
  const id = attemptId;
  const fail = (error: TransportError): void => {
    if (id !== attemptId) return;
    if (error === 'not-found' && asked) {
      asked = false;
      setStatus('not-found');
    }
    retryLater();
  };
  retryTimer = setTimeout(() => fail('not-found'), ATTEMPT_TIMEOUT_MS);
  stopAttempt = transport.connect(code, {
    open(opened) {
      if (id === attemptId) connected(opened);
      else opened.close();
    },
    error: fail,
  });
}

/** Prochaine tentative après le délai prévu, sans rien signaler. */
function retryLater(): void {
  disconnect();
  const delay = RETRY_DELAYS_MS[Math.min(failures, RETRY_DELAYS_MS.length - 1)];
  failures++;
  retryTimer = setTimeout(attempt, delay);
}

function connected(opened: Channel): void {
  clearTimeout(retryTimer);
  stopAttempt = null;
  channel = opened;
  failures = 0;
  asked = false;
  opened.onData((data) => {
    if (channel === opened) receive(data);
  });
  opened.onClose(() => {
    if (channel === opened) lose();
  });
  heard();
  setStatus('connected');
  onPublish(send);
  pingTimer = setInterval(() => send({ t: 'ping' }), PING_MS);
  send(currentState(false));
  const setup = currentSetup();
  if (setup) send(setup);
}

function receive(data: unknown): void {
  heard();
  if (parseTvMessage(data)?.t !== 'replaced') return;
  // Insister couperait l'autre téléphone, qui ferait de même : attendre un geste.
  disconnect();
  setStatus('replaced');
}

/** La télé vient de répondre : repousse le constat de silence. */
function heard(): void {
  lastHeard = Date.now();
  clearTimeout(silenceTimer);
  silenceTimer = setTimeout(lose, SILENCE_MS);
}

/** Liaison perdue : silencieuse, la partie continue sans la télé. */
function lose(): void {
  setStatus('connecting');
  retryLater();
}

function send(message: PhoneMessage): void {
  try {
    channel?.send(message);
  } catch {
    lose();
  }
}

/**
 * Retour au premier plan ou du réseau : tente aussitôt, sauf si la télé
 * répondait encore il y a peu ou si un autre téléphone a pris la main.
 */
function wake(): void {
  if (status === 'none' || status === 'replaced') return;
  if (channel && Date.now() - lastHeard < SILENCE_MS) {
    send({ t: 'ping' });
    return;
  }
  if (channel) setStatus('connecting');
  failures = 0;
  attempt();
}
