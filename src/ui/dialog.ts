import { isNoelOn } from '../noel';
import { onBack } from './back';
import { panelDecor } from './noel-decor';

/** Bouton d'une fenêtre de confirmation. */
export interface DialogAction {
  label: string;
  /** `primary` : bouton mis en avant, qui reçoit le focus ; `danger` : action destructrice. */
  kind?: 'primary' | 'danger';
  id?: string;
  /**
   * Appelée au toucher du bouton, qui lui est passé (pour changer son libellé,
   * par exemple). La fenêtre ne se ferme pas d'elle-même : appeler la fonction
   * renvoyée par {@link openDialog}.
   */
  onSelect: (button: HTMLButtonElement) => void;
}

export interface DialogOptions {
  title: string;
  message?: string;
  /** Contenu libre, placé entre le message et les boutons. */
  content?: HTMLElement;
  /** Boutons, empilés en pleine largeur dans l'ordre donné. */
  actions: DialogAction[];
}

let dialogCount = 0;

/**
 * Ouvre une fenêtre de confirmation modale par-dessus l'écran courant
 * (`role="dialog"`, titre relié par `aria-labelledby`) et renvoie la fonction
 * qui la ferme.
 *
 * - Le focus va au bouton `primary` (sinon au premier bouton) ; il est rendu
 *   à l'élément qui l'avait à l'ouverture, s'il est encore affiché.
 * - Échap, Retour (Android) ou un toucher sur le fond ferment la fenêtre sans
 *   rien faire d'autre. Un clic sur le fond ne compte que s'il a commencé sur
 *   le fond : le relâchement d'un appui long qui vient d'ouvrir la fenêtre ne
 *   la referme pas.
 * - La fonction de fermeture peut être appelée plusieurs fois sans effet.
 */
export function openDialog({ title, message, content, actions }: DialogOptions): () => void {
  const trigger = document.activeElement;
  const titleId = `dialog-title-${++dialogCount}`;

  const overlay = document.createElement('div');
  overlay.className = 'dialog';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-labelledby', titleId);

  const panel = document.createElement('div');
  panel.className = 'dialog-panel';

  const heading = document.createElement('h2');
  heading.id = titleId;
  heading.textContent = title;
  panel.append(heading);

  if (message) {
    const text = document.createElement('p');
    text.className = 'dialog-message';
    text.textContent = message;
    panel.append(text);
  }
  if (content) panel.append(content);

  const buttons = document.createElement('div');
  buttons.className = 'actions';
  const created = actions.map((action) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = action.kind ? `button dialog-action ${action.kind}` : 'button dialog-action';
    if (action.id) el.id = action.id;
    el.textContent = action.label;
    el.addEventListener('click', () => action.onSelect(el));
    buttons.append(el);
    return el;
  });
  panel.append(buttons);
  if (isNoelOn()) panel.prepend(panelDecor());
  overlay.append(panel);

  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    removeBack();
    overlay.remove();
    if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    // Un seul effet par appui : ni message caché dessous, ni Retour (CloseWatcher).
    event.preventDefault();
    close();
  };

  let downOnBackdrop = false;
  overlay.addEventListener('pointerdown', (event) => {
    downOnBackdrop = event.target === overlay;
  });
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay && downOnBackdrop) close();
    downOnBackdrop = false;
  });
  // Phase de capture : avant l'écoute d'un message affiché sous la fenêtre.
  document.addEventListener('keydown', onKey, true);
  const removeBack = onBack(close);

  document.body.append(overlay);
  const primary = actions.findIndex((action) => action.kind === 'primary');
  created[Math.max(primary, 0)]?.focus();
  return close;
}
