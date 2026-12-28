import { isNoelOn } from '../noel';
import { loadGame } from '../storage';
import { currentScreen, onNavigate } from '../ui/router';
import { TV_PROTOCOL, type DrawMessage, type NumbersMessage, type SetupMessage, type StateMessage } from './protocol';

type Recipient = (message: StateMessage | DrawMessage | NumbersMessage | SetupMessage) => void;

let recipient: Recipient | null = null;
/** Les changements d'écran sont déjà suivis (`onNavigate` ne permet pas de se désabonner). */
let followsScreens = false;
/** Dernière préparation annoncée ; ne vaut que sur l'écran de préparation, et plus dès qu'un tirage commence. */
let setup: SetupMessage | null = null;
/** Un envoi de la préparation est déjà prévu. */
let setupQueued = false;

/**
 * Enregistre le destinataire des états et des tirages (ordre, numéros) ; null
 * pour le retirer. Il reçoit la partie à chaque saisie, correction ou
 * changement d'écran, mais pas l'état du moment : voir {@link currentState}.
 *
 * L'abonnement aux changements d'écran se fait ici, au premier destinataire, et
 * non au chargement du module : le routeur et les écrans, qui importent ce
 * module, s'importent en cercle.
 */
export function onPublish(send: Recipient | null): void {
  recipient = send;
  if (!send || followsScreens) return;
  followsScreens = true;
  onNavigate(() => publishGame(false));
}

/**
 * Envoie la partie sauvegardée si l'écran de partie est affiché, sinon null.
 * À appeler après la sauvegarde. `live` : une saisie vient d'être faite (faux
 * pour une correction ou un changement d'écran).
 *
 * Sans destinataire, ne fait rien et ne lit pas la sauvegarde. Une erreur du
 * destinataire est ignorée : la télé ne doit jamais gêner la saisie.
 */
export function publishGame(live: boolean): void {
  if (recipient) deliver(currentState(live));
}

/**
 * Annonce le tirage à la télé ; sans destinataire, ne fait rien ; ne lève
 * jamais. À appeler au début du mélange (`shuffle`) puis à l'annonce de l'ordre
 * (`reveal`), avec des noms nettoyés (`normalizeNames`).
 *
 * Quand ce téléphone réduit les animations, il ne mélange rien : `shuffle`
 * n'est alors pas envoyé.
 */
export function publishDraw(message: Omit<DrawMessage, 't'>): void {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  setup = null;
  if (message.phase === 'shuffle' && reduced) return;
  deliver({ t: 'draw', ...message });
}

/**
 * Annonce à la télé les numéros tirés pour une partie de Killer ; sans
 * destinataire, ne fait rien ; ne lève jamais. À appeler avec des noms nettoyés
 * (`normalizeNames`).
 */
export function publishNumbers(message: Omit<NumbersMessage, 't'>): void {
  setup = null;
  deliver({ t: 'numbers', ...message });
}

/**
 * Annonce à la télé la partie en préparation, à appeler à chaque changement ;
 * ne lève jamais. Envoyée juste après le code en cours : l'arrivée sur l'écran
 * envoie d'abord un état sans partie, qui l'effacerait.
 */
export function publishSetup(message: Omit<SetupMessage, 't'>): void {
  setup = { t: 'setup', ...message };
  if (setupQueued) return;
  setupQueued = true;
  queueMicrotask(() => {
    setupQueued = false;
    const current = currentSetup();
    if (current) deliver(current);
  });
}

/** Préparation affichée par le téléphone, à renvoyer à une télé qui vient d'être reliée ; `null` hors de cet écran ou pendant un tirage. */
export function currentSetup(): SetupMessage | null {
  return currentScreen() === 'setup' ? setup : null;
}

function deliver(message: Parameters<Recipient>[0]): void {
  try {
    recipient?.(message);
  } catch {
    // Liaison perdue : l'état complet sera renvoyé à la reconnexion.
  }
}

/**
 * État à envoyer à la télé, relu de la sauvegarde. `game` est null hors de
 * l'écran de partie, même si une partie est à reprendre. La télé suit le thème
 * de Noël du téléphone (`noel`).
 */
export function currentState(live: boolean): StateMessage {
  const saved = currentScreen() === 'game' ? loadGame() : null;
  return {
    t: 'state',
    v: TV_PROTOCOL,
    game: saved?.status === 'ok' ? saved.game : null,
    live,
    noel: isNoelOn(),
  };
}
