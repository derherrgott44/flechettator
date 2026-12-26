import { fr } from '../i18n/fr';
import { loadTvCode } from '../storage';
import { onTvStatus, setTv, tvStatus, type TvStatus } from '../tv/link';
import { isTvCode } from '../tv/protocol';
import { openDialog } from './dialog';

const CODE_LENGTH = 6;

/** Arrête le suivi du bouton affiché précédemment : l'accueil est recréé à chaque passage. */
let stopFollowing = (): void => {};

function label(status: TvStatus): string {
  if (status === 'connected') return fr.tvConnected;
  // « Introuvable » : les tentatives continuent, seule la fenêtre du code le signale.
  if (status === 'connecting' || status === 'not-found') return fr.tvConnecting;
  return fr.tvShow;
}

/** Bouton de l'accueil : indique l'état de la liaison et ouvre la fenêtre du code. */
export function createTvButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button tv-link';
  button.textContent = label(tvStatus());
  button.addEventListener('click', openTvDialog);
  stopFollowing();
  stopFollowing = onTvStatus((status) => {
    button.textContent = label(status);
  });
  return button;
}

/**
 * Fenêtre du code de la télé : relier, changer de code ou oublier la télé.
 * Elle se ferme d'elle-même une fois la télé reliée après « Valider ». Si un
 * autre téléphone avait pris la main, l'ouvrir suffit à la reprendre ; elle
 * reste alors ouverte, pour laisser changer de code ou oublier la télé.
 */
function openTvDialog(): void {
  const saved = loadTvCode();
  /** Un code a été validé dans cette fenêtre. */
  let asked = false;
  const link = (code: string): void => {
    asked = true;
    setTv(code);
  };
  if (saved && tvStatus() === 'replaced') setTv(saved);

  const input = document.createElement('input');
  input.className = 'tv-code-input';
  input.inputMode = 'numeric';
  input.enterKeyHint = 'done';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', fr.tvCode);
  input.value = saved ?? '';
  input.addEventListener('input', () => {
    const digits = input.value.replace(/[^0-9]/g, '').slice(0, CODE_LENGTH);
    if (digits !== input.value) input.value = digits;
  });

  const text = document.createElement('p');
  text.className = 'tv-code-status';
  text.setAttribute('role', 'status');

  const content = document.createElement('div');
  content.className = 'tv-code';
  content.append(input, text);

  const validate = (): void => {
    if (!isTvCode(input.value)) {
      text.textContent = fr.tvCodeRequired;
      input.focus();
    } else if (tvStatus() === 'connected' && input.value === loadTvCode()) {
      close();
    } else {
      link(input.value);
      showStatus(tvStatus());
    }
  };
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    // Valider peut fermer la fenêtre et rendre le focus au bouton de l'accueil,
    // que la même touche presserait aussitôt.
    event.preventDefault();
    validate();
  });

  const showStatus = (status: TvStatus): void => {
    if (status === 'connected' && asked) return close();
    if (status === 'not-found') text.textContent = fr.tvNotFound;
    else text.textContent = status === 'connecting' || status === 'connected' ? label(status) : '';
  };

  const close = openDialog({
    title: fr.tvShow,
    // Espace de largeur nulle : l'adresse, plus large que la fenêtre, se coupe après le nom du site.
    message: fr.tvOpenPage(`${location.host}\u200b${import.meta.env.BASE_URL}tv/`),
    content,
    actions: [
      { label: fr.validate, kind: 'primary', id: 'tv-validate', onSelect: validate },
      { label: fr.close, id: 'tv-close', onSelect: () => close() },
      ...(saved
        ? [
            {
              label: fr.tvForget,
              kind: 'danger' as const,
              id: 'tv-forget',
              onSelect: () => {
                setTv(null);
                close();
              },
            },
          ]
        : []),
    ],
  });
  if (!saved) input.focus();
  showStatus(tvStatus());

  const stop = onTvStatus((status) => {
    // Fenêtre déjà fermée (bouton, Échap ou toucher sur le fond).
    if (!content.isConnected) stop();
    else showStatus(status);
  });
}
