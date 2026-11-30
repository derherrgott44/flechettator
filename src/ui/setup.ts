import { fr } from '../i18n/fr';
import { forgetPlayer, loadRecentPlayers, rememberPlayers, saveGame } from '../storage';
import { openDialog } from './dialog';
import { MAX_NAME_LENGTH, moveItem, normalizeNames, shuffle } from './players';
import { navigate } from './router';

const MAX_PLAYERS = 4;
const DEFAULT_PLAYER_COUNT = 2;
/** Durée d'appui sur une puce de joueur récent avant de proposer sa suppression. */
const LONG_PRESS_MS = 500;
/** Déplacement du doigt (en px) au-delà duquel l'appui n'est plus un appui long. */
const LONG_PRESS_TOLERANCE = 10;

/**
 * Lance une partie à partir des noms tels que saisis (`''` pour un champ vide).
 *
 * Seuls les noms réellement saisis rejoignent les joueurs récents : les noms
 * par défaut `J1`… n'y sont pas mémorisés.
 */
export function startGame(players: string[]): void {
  const names = normalizeNames(players);
  rememberPlayers(names.filter((_, i) => players[i].trim() !== ''));
  saveGame({ players: names, log: [] });
  navigate('game');
}

/**
 * Écran de préparation : nombre de joueurs (1 à 4), un champ par joueur,
 * puces des joueurs récents (appui long pour en supprimer un),
 * réordonnancement (glisser-déposer, ↑/↓ et ordre aléatoire) et lancement de
 * la partie.
 *
 * Les 4 champs sont conservés en mémoire : réduire puis augmenter le nombre de
 * joueurs ne perd pas les noms déjà saisis.
 */
export function render(root: HTMLElement): void {
  let count = DEFAULT_PLAYER_COUNT;
  let names: string[] = Array(MAX_PLAYERS).fill('');
  let recent = loadRecentPlayers();

  /** Réordonne les joueurs visibles puis redessine l'écran. */
  const move = (from: number, to: number): void => {
    names = [...moveItem(names.slice(0, count), from, to), ...names.slice(count)];
    draw();
  };

  /** Mélange les joueurs visibles ; les champs au-delà du nombre choisi ne bougent pas. */
  const shuffleVisible = (): void => {
    names = [...shuffle(names.slice(0, count)), ...names.slice(count)];
    draw();
  };

  /**
   * Demande confirmation avant de retirer `name` des joueurs récents. Les
   * champs déjà remplis (même avec ce nom) et la partie sauvegardée ne sont
   * pas touchés.
   */
  const confirmForget = (name: string): void => {
    const close = openDialog({
      title: fr.forgetPlayerTitle(name),
      actions: [
        { label: fr.keepPlayer, kind: 'primary', id: 'keep-player', onSelect: () => close() },
        {
          label: fr.forgetPlayer,
          kind: 'danger',
          id: 'forget-player',
          onSelect: () => {
            close();
            forgetPlayer(name);
            recent = loadRecentPlayers();
            draw();
          },
        },
      ],
    });
  };

  const draw = (): void => {
    const screen = document.createElement('section');
    screen.className = 'screen setup';

    const header = document.createElement('header');
    header.className = 'setup-header';
    const back = button(fr.back, 'button back');
    back.addEventListener('click', () => navigate('home'));
    const title = document.createElement('h1');
    title.textContent = fr.setupTitle;
    header.append(back, title);
    screen.append(header);

    const countGroup = document.createElement('fieldset');
    countGroup.className = 'player-count';
    const legend = document.createElement('legend');
    legend.textContent = fr.playerCount;
    countGroup.append(legend);
    for (let n = 1; n <= MAX_PLAYERS; n++) {
      const option = button(String(n), 'button count-option');
      option.dataset.count = String(n);
      option.setAttribute('aria-pressed', String(n === count));
      option.addEventListener('click', () => {
        count = n;
        draw();
      });
      countGroup.append(option);
    }
    screen.append(countGroup);

    const list = document.createElement('ol');
    list.className = 'player-list';
    for (let i = 0; i < count; i++) {
      list.append(playerRow(i));
    }
    screen.append(list);

    const shuffleButton = button(fr.shufflePlayers, 'button shuffle');
    shuffleButton.disabled = count < 2;
    shuffleButton.addEventListener('click', shuffleVisible);
    screen.append(shuffleButton);

    if (recent.length > 0) {
      const title = document.createElement('h2');
      title.textContent = fr.recentPlayers;
      const chips = document.createElement('div');
      chips.className = 'chips';
      for (const name of recent) {
        const chip = button(name, 'recent-player');
        chip.dataset.name = name;
        const wasLongPress = onLongPress(chip, () => confirmForget(name));
        chip.addEventListener('click', () => {
          if (wasLongPress()) return;
          const empty = names.slice(0, count).findIndex((n) => n.trim() === '');
          if (empty === -1) return;
          names[empty] = name.slice(0, MAX_NAME_LENGTH);
          draw();
        });
        chips.append(chip);
      }
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = fr.forgetPlayerHint;
      screen.append(title, chips, hint);
    }

    const start = button(fr.start, 'button start-game');
    start.addEventListener('click', () => startGame(names.slice(0, count)));
    screen.append(start);

    root.replaceChildren(screen);
  };

  /** Ligne d'un joueur : poignée de glisser-déposer, champ du nom, boutons ↑/↓. */
  const playerRow = (i: number): HTMLLIElement => {
    const row = document.createElement('li');
    row.className = 'player-row';

    const handle = document.createElement('span');
    handle.className = 'drag-handle';
    handle.textContent = '≡';
    handle.setAttribute('aria-hidden', 'true');
    handle.addEventListener('pointerdown', (event) => startDrag(event, row, i));

    const input = document.createElement('input');
    input.className = 'player-name';
    input.type = 'text';
    input.maxLength = MAX_NAME_LENGTH;
    input.value = names[i];
    input.placeholder = `J${i + 1}`;
    input.setAttribute('aria-label', `${fr.playerName} ${i + 1}`);
    input.addEventListener('input', () => {
      names[i] = input.value;
    });

    const up = button('↑', 'button move');
    up.dataset.move = 'up';
    up.dataset.index = String(i);
    up.setAttribute('aria-label', fr.moveUp);
    up.disabled = i === 0;
    up.addEventListener('click', () => move(i, i - 1));

    const down = button('↓', 'button move');
    down.dataset.move = 'down';
    down.dataset.index = String(i);
    down.setAttribute('aria-label', fr.moveDown);
    down.disabled = i === count - 1;
    down.addEventListener('click', () => move(i, i + 1));

    row.append(handle, input, up, down);
    return row;
  };

  /**
   * Glisser-déposer d'une ligne (Pointer Events). Pendant le geste, ce sont
   * les lignes voisines qui sont déplacées autour de la ligne saisie : celle-ci
   * reste dans le DOM et garde la capture du pointeur. L'ordre est appliqué
   * au relâchement.
   */
  const startDrag = (event: PointerEvent, row: HTMLLIElement, from: number): void => {
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    row.classList.add('dragging');
    let to = from;

    const onMove = (e: PointerEvent): void => {
      let prev = row.previousElementSibling;
      while (prev && e.clientY < middle(prev)) {
        row.after(prev);
        to--;
        prev = row.previousElementSibling;
      }
      let next = row.nextElementSibling;
      while (next && e.clientY > middle(next)) {
        row.before(next);
        to++;
        next = row.nextElementSibling;
      }
    };
    const stop = (): void => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onCancel);
    };
    const onUp = (): void => {
      stop();
      move(from, to);
    };
    // Geste interrompu par le système : on revient à l'ordre d'avant.
    const onCancel = (): void => {
      stop();
      draw();
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onCancel);
  };

  draw();
}

/**
 * Détecte un appui long (Pointer Events) sur `el` : `onLong` est appelée
 * après {@link LONG_PRESS_MS} ms d'appui sans relâcher, sans quitter l'élément
 * et sans bouger de plus de {@link LONG_PRESS_TOLERANCE} px. Le menu
 * contextuel natif de l'appui long est bloqué.
 *
 * Renvoie une fonction à appeler au début du gestionnaire `click` : elle
 * indique si ce clic termine un appui long (il doit alors être ignoré) et
 * consomme l'information. Elle est aussi remise à zéro à chaque nouvel appui,
 * au cas où le navigateur n'émettrait pas de clic après un appui long.
 */
function onLongPress(el: HTMLElement, onLong: () => void): () => boolean {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let startX = 0;
  let startY = 0;
  let fired = false;

  const cancel = (): void => {
    clearTimeout(timer);
    timer = undefined;
  };
  el.addEventListener('pointerdown', (event) => {
    cancel();
    fired = false;
    startX = event.clientX;
    startY = event.clientY;
    timer = setTimeout(() => {
      timer = undefined;
      // L'écran a pu être remplacé pendant l'appui : aucun pointerleave n'est
      // alors émis, on n'ouvre pas de confirmation sur un autre écran.
      if (!el.isConnected) return;
      fired = true;
      onLong();
    }, LONG_PRESS_MS);
  });
  el.addEventListener('pointermove', (event) => {
    if (timer === undefined) return;
    const distance = Math.hypot(event.clientX - startX, event.clientY - startY);
    if (distance > LONG_PRESS_TOLERANCE) cancel();
  });
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('contextmenu', (event) => event.preventDefault());

  return () => {
    const wasLong = fired;
    fired = false;
    return wasLong;
  };
}

function middle(el: Element): number {
  const rect = el.getBoundingClientRect();
  return rect.top + rect.height / 2;
}

function button(label: string, className: string): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = className;
  el.textContent = label;
  return el;
}
