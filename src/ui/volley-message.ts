import { fr } from '../i18n/fr';
import { isNoelOn } from '../noel';
import { MAX_VOLLEY } from '../x01/engine';
import { onBack } from './back';
import { fitText } from './fit';
import { snowEdge } from './noel-decor';

/** Durée d'affichage du message de fin de volée (ms). */
export const VOLLEY_MESSAGE_MS = 2000;
/**
 * Délai laissé au clic après le relâchement (ms) : passé ce délai, il n'y en
 * aura pas (appui long, geste) et le message se ferme.
 */
const RELEASE_MS = 300;
/** Tailles maximales du nom et du score (px), réduites jusqu'à tenir en largeur. */
const NAME_MAX_PX = 48;
const SCORE_MAX_PX = 240;
/** Part de la hauteur de l'écran que le score ne dépasse pas (paysage). */
const SCORE_HEIGHT_RATIO = 0.4;

/**
 * Affiche en plein écran le score de la volée qui vient de se terminer : nom
 * du joueur, points retenus (« 180 ! », « Bust ! ») et score restant. Les points
 * et la bande du bord gauche sont à la couleur `color` du joueur. Le message est
 * ajouté à `parent` et ne prend pas le focus. Renvoie sa fermeture, appelable
 * plusieurs fois.
 *
 * Il est annoncé aux lecteurs d'écran par `status`, zone `role="status"` déjà
 * présente dans l'écran (une zone insérée déjà remplie n'est souvent pas lue),
 * vidée à la fermeture ; le message visible leur est masqué.
 *
 * Il se retire au bout de {@link VOLLEY_MESSAGE_MS}, ou plus tôt par un toucher,
 * Échap ou Retour (Android). Tant qu'un doigt est posé dessus, il reste en
 * place jusqu'au clic du relâchement : retiré avant, ce clic atteindrait la
 * touche cachée dessous.
 * Échap et Retour n'ont alors aucun effet, sur l'écran caché non plus.
 *
 * Si l'écran est vidé sans appeler la fermeture (navigation), la minuterie
 * retire elle-même les écoutes du document.
 */
export function showVolleyMessage(
  parent: HTMLElement,
  status: HTMLElement,
  message: { name: string; points: number; bust: boolean; remaining: number; color: string },
): () => void {
  const overlay = document.createElement('div');
  overlay.className = 'volley-message';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.style.setProperty('--color', message.color);
  const max = !message.bust && message.points === MAX_VOLLEY;

  const line = (part: string, text: string): HTMLElement => {
    const el = document.createElement('div');
    el.className = `volley-message-${part}`;
    el.textContent = text;
    overlay.append(el);
    return el;
  };
  const name = line('name', message.name);
  const score = line('score', message.bust ? fr.bust : max ? fr.maxVolley : String(message.points));
  const remaining = line('remaining', fr.remainingAfter(message.remaining));
  // Un nœud par message : deux volées identiques de suite sont annoncées toutes
  // les deux, et la fermeture n'efface pas l'annonce d'un message plus récent.
  const announcement = document.createTextNode(
    [name, score, remaining].map((el) => el.textContent).join(', '),
  );

  /** Doigts (ou bouton de souris) posés sur le message et pas encore levés. */
  const pressed = new Set<number>();
  const close = (): void => {
    clearTimeout(timer);
    removeBack();
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('pointerup', onRelease);
    document.removeEventListener('pointercancel', onRelease);
    overlay.remove();
    announcement.remove();
  };
  /**
   * Fin du délai : ferme le message, ou revient voir plus tard tant qu'un doigt
   * est posé dessus (et que l'écran n'a pas été vidé entre-temps).
   */
  const expire = (): void => {
    if (pressed.size > 0 && overlay.isConnected) timer = setTimeout(expire, RELEASE_MS);
    else close();
  };
  /** Doigt posé : c'est son relâchement qui fermera le message. */
  const closeUnlessPressed = (): void => {
    if (pressed.size === 0) close();
  };
  const onKey = (event: KeyboardEvent): void => {
    // Touche déjà traitée par une fenêtre ouverte par-dessus le message.
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    // Un seul effet par appui : la touche ne doit pas déclencher aussi Retour.
    event.preventDefault();
    closeUnlessPressed();
  };
  const onRelease = (event: PointerEvent): void => {
    if (!pressed.delete(event.pointerId)) return;
    clearTimeout(timer);
    timer = setTimeout(expire, RELEASE_MS);
  };

  overlay.addEventListener('pointerdown', (event) => pressed.add(event.pointerId));
  // Le menu contextuel (appui long, clic droit) masquerait le relâchement.
  overlay.addEventListener('contextmenu', (event) => event.preventDefault());
  overlay.addEventListener('click', close);
  // Relâchement écouté sur le document : la souris peut avoir quitté la fenêtre.
  document.addEventListener('keydown', onKey);
  document.addEventListener('pointerup', onRelease);
  document.addEventListener('pointercancel', onRelease);
  const removeBack = onBack(closeUnlessPressed);
  let timer = setTimeout(expire, VOLLEY_MESSAGE_MS);

  if (isNoelOn()) overlay.append(snowEdge());
  parent.append(overlay);
  status.append(announcement);
  // Les largeurs ne sont connues qu'une fois le message dans le document.
  fitText(name, NAME_MAX_PX);
  fitText(score, Math.min(SCORE_MAX_PX, Math.floor(window.innerHeight * SCORE_HEIGHT_RATIO)));
  return close;
}
