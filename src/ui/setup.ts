import { fr } from '../i18n/fr';
import {
  forgetPlayer,
  loadRandomOrder,
  loadRecentPlayers,
  rememberPlayers,
  saveGame,
  saveRandomOrder,
} from '../storage';
import { openDialog } from './dialog';
import { animateDraw, drawList, drawOrder, revealOrder } from './draw';
import { MAX_NAME_LENGTH, duplicateIndices, moveItem, nameKey, normalizeNames } from './players';
import { navigate } from './router';

const MAX_PLAYERS = 4;
const DEFAULT_PLAYER_COUNT = 2;
/** Durée d'appui sur une puce de joueur récent avant de proposer sa suppression. */
const LONG_PRESS_MS = 500;
/** Déplacement du doigt (en px) au-delà duquel l'appui n'est plus un appui long. */
const LONG_PRESS_TOLERANCE = 10;

/**
 * Lance une partie à partir des noms tels que saisis (nettoyés par
 * {@link normalizeNames}) et les mémorise parmi les joueurs récents. Ne fait
 * rien si un nom est vide ou porté par deux joueurs ({@link duplicateIndices}).
 */
export function startGame(players: string[]): void {
  const names = normalizeNames(players);
  if (names.some((name) => name === '') || duplicateIndices(names).size > 0) return;
  rememberPlayers(names);
  saveGame({ players: names, log: [] });
  navigate('game');
}

/**
 * Ce qui empêche de lancer la partie, à afficher sous « Commencer » : un nom
 * manquant (un nom fait d'espaces ne compte pas), sinon un nom en double ;
 * `null` si les noms sont valides.
 */
function startProblem(players: string[]): string | null {
  if (players.some((name) => name.trim() === '')) return fr.nameRequired;
  if (duplicateIndices(players).size > 0) return fr.duplicateName;
  return null;
}

/**
 * Écran de préparation : nombre de joueurs (1 à 4), un champ par joueur,
 * puces des joueurs récents (appui long pour en supprimer un),
 * réordonnancement (glisser-déposer, ↑/↓), case « Ordre aléatoire » et
 * lancement de la partie.
 *
 * « Commencer » reste désactivé tant qu'un joueur n'a pas de nom ou que deux
 * joueurs ont le même nom (champs concernés signalés, puce d'un joueur récent
 * déjà saisi désactivée). Si la case
 * « Ordre aléatoire » est cochée (choix mémorisé), « Commencer » tire l'ordre
 * au sort avec une animation de mélange des lignes, l'annonce en grand
 * ({@link revealOrder}), puis lance la partie dans cet ordre ; l'écran ne
 * réagit plus aux touchers pendant le tirage, et les joueurs y sont de simples
 * étiquettes (plus de champs, poignées ni flèches).
 *
 * Les 4 champs sont conservés en mémoire : réduire puis augmenter le nombre de
 * joueurs ne perd pas les noms déjà saisis.
 */
export function render(root: HTMLElement): void {
  let count = DEFAULT_PLAYER_COUNT;
  let names: string[] = Array(MAX_PLAYERS).fill('');
  let recent = loadRecentPlayers();
  let randomOrder = loadRandomOrder();
  /**
   * Éléments mis à jour à chaque saisie sans redessiner l'écran (le champ en
   * cours de saisie garderait sinon mal le focus) : « Commencer » et son aide,
   * champs des noms, puces des joueurs récents.
   */
  let start: HTMLButtonElement | null = null;
  let startHint: HTMLElement | null = null;
  let inputs: HTMLInputElement[] = [];
  let chipButtons: HTMLButtonElement[] = [];

  const updateValidity = (): void => {
    const players = names.slice(0, count);
    const problem = startProblem(players);
    if (start) start.disabled = problem !== null;
    if (startHint) {
      startHint.hidden = problem === null;
      startHint.textContent = problem ?? '';
    }
    const duplicates = duplicateIndices(players);
    inputs.forEach((input, i) => {
      if (duplicates.has(i)) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    });
    const used = new Set(players.map(nameKey));
    for (const chip of chipButtons) chip.disabled = used.has(nameKey(chip.dataset.name ?? ''));
  };

  /** Réordonne les joueurs visibles puis redessine l'écran. */
  const move = (from: number, to: number): void => {
    names = [...moveItem(names.slice(0, count), from, to), ...names.slice(count)];
    draw();
  };

  /**
   * « Commencer » : lance la partie dans l'ordre affiché, ou, avec la case
   * « Ordre aléatoire » (et au moins 2 joueurs), après le tirage animé. Si
   * l'écran est quitté pendant le tirage, aucune partie n'est lancée.
   */
  const begin = async (
    screen: HTMLElement,
    list: HTMLElement,
    button: HTMLButtonElement,
  ): Promise<void> => {
    const players = names.slice(0, count);
    if (startProblem(players) !== null) return;
    if (!randomOrder || count < 2) {
      startGame(players);
      return;
    }
    const order = drawOrder(count);
    screen.setAttribute('inert', '');
    button.textContent = fr.drawing;
    // Les lignes de saisie (champs, poignées, flèches) cèdent la place à de simples étiquettes.
    const labels = drawList(normalizeNames(players));
    list.replaceWith(labels);
    await animateDraw(labels, order);
    if (!labels.isConnected) return;
    const drawn = order.map((i) => players[i]);
    // Le panneau va dans `root`, hors de l'écran inerte, pour rester touchable.
    if (!(await revealOrder(root, normalizeNames(drawn)))) return;
    startGame(drawn);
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
    inputs = [];
    chipButtons = [];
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

    const randomLabel = document.createElement('label');
    randomLabel.className = 'checkbox';
    const randomBox = document.createElement('input');
    randomBox.type = 'checkbox';
    randomBox.className = 'random-order';
    randomBox.checked = randomOrder;
    randomBox.disabled = count < 2;
    randomBox.addEventListener('change', () => {
      randomOrder = randomBox.checked;
      saveRandomOrder(randomOrder);
    });
    randomLabel.append(randomBox, fr.randomOrder);
    screen.append(randomLabel);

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
        chipButtons.push(chip);
      }
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = fr.forgetPlayerHint;
      screen.append(title, chips, hint);
    }

    const startButton = button(fr.start, 'button start-game');
    startButton.addEventListener('click', () => void begin(screen, list, startButton));
    const hint = document.createElement('p');
    hint.className = 'hint start-hint';
    start = startButton;
    startHint = hint;
    updateValidity();
    screen.append(startButton, hint);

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
    inputs.push(input);
    input.className = 'player-name';
    input.type = 'text';
    input.maxLength = MAX_NAME_LENGTH;
    input.value = names[i];
    input.placeholder = `J${i + 1}`;
    input.setAttribute('aria-label', `${fr.playerName} ${i + 1}`);
    input.addEventListener('input', () => {
      names[i] = input.value;
      updateValidity();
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
