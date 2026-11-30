import { fr } from '../i18n/fr';
import { loadRecentPlayers, rememberPlayers, saveGame } from '../storage';
import { MAX_NAME_LENGTH, moveItem, normalizeNames } from './players';
import { navigate } from './router';

const MAX_PLAYERS = 4;
const DEFAULT_PLAYER_COUNT = 2;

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
 * puces des joueurs récents, réordonnancement (glisser-déposer et ↑/↓) et
 * lancement de la partie.
 *
 * Les 4 champs sont conservés en mémoire : réduire puis augmenter le nombre de
 * joueurs ne perd pas les noms déjà saisis.
 */
export function render(root: HTMLElement): void {
  let count = DEFAULT_PLAYER_COUNT;
  let names: string[] = Array(MAX_PLAYERS).fill('');
  const recent = loadRecentPlayers();

  /** Réordonne les joueurs visibles puis redessine l'écran. */
  const move = (from: number, to: number): void => {
    names = [...moveItem(names.slice(0, count), from, to), ...names.slice(count)];
    draw();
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

    if (recent.length > 0) {
      const title = document.createElement('h2');
      title.textContent = fr.recentPlayers;
      const chips = document.createElement('div');
      chips.className = 'chips';
      for (const name of recent) {
        const chip = button(name, 'recent-player');
        chip.dataset.name = name;
        chip.addEventListener('click', () => {
          const empty = names.slice(0, count).findIndex((n) => n.trim() === '');
          if (empty === -1) return;
          names[empty] = name.slice(0, MAX_NAME_LENGTH);
          draw();
        });
        chips.append(chip);
      }
      screen.append(title, chips);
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
