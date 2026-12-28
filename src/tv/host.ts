import { loadTvHostCode, saveTvHostCode } from '../storage';
import { SILENCE_MS, TV_PROTOCOL, isTvCode, parsePhoneMessage, type TvMessage } from './protocol';
import type { LinkState, TvScreen } from './screens';
import { peerTransport, type Channel, type Transport, type TransportError } from './transport';

/** Délai avant de redemander un code occupé (ms). */
const TAKEN_RETRY_MS = 3000;
/** Durée d'occupation continue au bout de laquelle un nouveau code est créé (ms). */
const TAKEN_MAX_MS = 90_000;
/** Délai avant une nouvelle tentative quand le service est injoignable (ms). */
const NETWORK_RETRY_MS = 5000;
/** Sans réponse du service au bout de ce délai, il est considéré injoignable (ms). */
const READY_TIMEOUT_MS = 10_000;

/** Indicateur de session : la page a déjà été rechargée pour un écart de version. */
const RELOADED_KEY = 'flechettator.tvReloaded';

function newCode(): string {
  return String(100_000 + Math.floor(Math.random() * 900_000));
}

/** Code de cette télé, créé et enregistré au premier appel. */
function ownCode(): string {
  const saved = loadTvHostCode();
  if (saved && isTvCode(saved)) return saved;
  const code = newCode();
  saveTvHostCode(code);
  return code;
}

/** Vrai si le rechargement est permis ; faux s'il a déjà eu lieu ou ne peut pas être noté. */
function armReload(): boolean {
  try {
    if (sessionStorage.getItem(RELOADED_KEY) !== null) return false;
    sessionStorage.setItem(RELOADED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

function disarmReload(): void {
  try {
    sessionStorage.removeItem(RELOADED_KEY);
  } catch {
    // sessionStorage inaccessible : rien n'y a été noté.
  }
}

/** Téléphone qui a la main. */
interface Phone {
  channel: Channel;
  /** A parlé depuis moins de {@link SILENCE_MS}. */
  alive: boolean;
  /** Écran voulu par son dernier état ; null tant qu'il n'en a pas envoyé. */
  link: 'connected' | 'outdated' | null;
}

/**
 * Tient la liaison côté télé et pilote `screen` ; renvoie la fonction qui
 * l'arrête.
 *
 * - Un seul téléphone : le dernier relié prend la main, l'autre est prévenu
 *   (`replaced`) puis coupé.
 * - Un téléphone muet est donné perdu, mais son canal est gardé : s'il se
 *   réveille, un message suffit pour revenir.
 * - Le service peut tomber sans couper un téléphone déjà relié : la télé s'y
 *   reconnecte alors en arrière-plan, sans rien afficher.
 * - Code occupé (service qui n'a pas vu partir la page précédente) : le même
 *   est redemandé, puis remplacé, mais jamais tant qu'un téléphone répond.
 * - Version différente : la page se recharge une fois (`reload`), puis demande
 *   de mettre l'application à jour.
 */
export function startTvHost(
  screen: TvScreen,
  transport: Transport = peerTransport,
  reload: () => void = () => location.reload(),
): () => void {
  let code = ownCode();
  let link: LinkState = 'waiting';
  let phone: Phone | null = null;
  let phoneSeen = false;
  let serviceDown = false;
  /** Temps déjà passé à redemander un code occupé. */
  let takenMs = 0;
  let stopHosting = (): void => {};
  let hostTimer: ReturnType<typeof setTimeout> | undefined;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;

  const setLink = (next: LinkState): void => {
    if (next === link) return;
    link = next;
    screen.setLink(next);
  };

  /** Met l'écran à jour quand aucun téléphone ne répond. */
  const showNoPhone = (): void => {
    if (phone?.alive) return;
    setLink(serviceDown ? 'offline' : phoneSeen ? 'lost' : 'waiting');
  };

  const losePhone = (lost: Phone): void => {
    clearTimeout(silenceTimer);
    lost.alive = false;
    showNoPhone();
  };

  const receive = (from: Phone, data: unknown): void => {
    from.alive = true;
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => losePhone(from), SILENCE_MS);

    const message = parsePhoneMessage(data);
    if (message?.t === 'ping') send(from.channel, { t: 'pong' });
    if (message?.t !== 'state') {
      if (from.link) setLink(from.link);
      if (message?.t === 'draw' && from.link === 'connected') screen.draw(message);
      if (message?.t === 'numbers' && from.link === 'connected') screen.numbers(message);
      return;
    }
    phoneSeen = true;
    if (message.v !== TV_PROTOCOL) {
      if (armReload()) return reload();
      from.link = 'outdated';
      setLink('outdated');
      return;
    }
    disarmReload();
    from.link = 'connected';
    setLink('connected');
    screen.show(message);
  };

  const welcome = (channel: Channel): void => {
    if (phone) {
      send(phone.channel, { t: 'replaced' });
      phone.channel.close();
    }
    const next: Phone = { channel, alive: true, link: null };
    phone = next;
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => losePhone(next), SILENCE_MS);
    channel.onData((data) => {
      if (phone === next) receive(next, data);
    });
    channel.onClose(() => {
      if (phone !== next) return;
      phone = null;
      losePhone(next);
    });
    send(channel, { t: 'hello', v: TV_PROTOCOL });
  };

  const fail = (error: TransportError): void => {
    stopHosting();
    serviceDown = error !== 'code-taken';
    showNoPhone();
    if (serviceDown || phone?.alive) takenMs = 0;
    if (serviceDown) return retryIn(NETWORK_RETRY_MS);
    if (takenMs < TAKEN_MAX_MS) {
      takenMs += TAKEN_RETRY_MS;
      return retryIn(TAKEN_RETRY_MS);
    }
    takenMs = 0;
    code = newCode();
    saveTvHostCode(code);
    screen.setCode(code);
    host();
  };

  const retryIn = (ms: number): void => {
    clearTimeout(hostTimer);
    hostTimer = setTimeout(host, ms);
  };

  const host = (): void => {
    clearTimeout(hostTimer);
    hostTimer = setTimeout(() => fail('network'), READY_TIMEOUT_MS);
    stopHosting = transport.host(code, {
      ready() {
        clearTimeout(hostTimer);
        serviceDown = false;
        takenMs = 0;
        showNoPhone();
      },
      channel: welcome,
      error: fail,
    });
  };

  /** Le réseau revient : inutile d'attendre la prochaine tentative. */
  const onOnline = (): void => {
    if (!serviceDown) return;
    stopHosting();
    serviceDown = false;
    host();
  };

  window.addEventListener('online', onOnline);
  screen.setCode(code);
  host();

  return () => {
    window.removeEventListener('online', onOnline);
    clearTimeout(hostTimer);
    clearTimeout(silenceTimer);
    stopHosting();
    phone?.channel.close();
    phone = null;
  };
}

/** Envoi sans risque : un canal déjà coupé est traité par sa fermeture ou par le silence. */
function send(channel: Channel, message: TvMessage): void {
  try {
    channel.send(message);
  } catch {
    // Rien à faire de plus.
  }
}
