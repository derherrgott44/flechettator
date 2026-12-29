import { fr } from '../i18n/fr';
import { isNoelOn } from '../noel';
import { vibrate } from '../platform';
import { animate } from './effects';
import { fitText } from './fit';
import { fullDecor } from './noel-decor';
import { PLAYER_COLORS } from './player-colors';
import { shuffle } from './players';

/**
 * Durées des étapes du mélange (ms) : les lignes s'échangent de plus en plus
 * lentement, la dernière étape amène l'ordre tiré (~2,1 s au total).
 */
const STEP_MS = [120, 130, 150, 170, 200, 240, 290, 350, 420];
/** Pause sur l'ordre final avant de rendre la main (ms). */
const FINAL_PAUSE_MS = 500;
/** Part de chaque étape occupée par le glissement (le reste est un temps d'arrêt). */
const SLIDE_RATIO = 0.85;
/** Durée d'affichage de l'ordre tiré avant le début de la partie (ms). */
export const REVEAL_MS = 3000;
/** Délai avant qu'un toucher abrège le mélange (ms). */
const TOUCH_DELAY_MS = 300;

/** Indices `0…n-1` dans un ordre aléatoire (tirage uniforme). */
export function drawOrder(n: number, random: () => number = Math.random): number[] {
  return shuffle(
    Array.from({ length: n }, (_, i) => i),
    random,
  );
}

/**
 * Anime le tirage au sort de l'ordre des lignes de `list` (ses éléments
 * enfants, de même hauteur ou non) : les lignes glissent et s'échangent de
 * place de plus en plus lentement, puis s'arrêtent sur `order` et y restent
 * {@link FINAL_PAUSE_MS} ms.
 *
 * `order[k]` est l'indice de départ de la ligne qui finit à la place `k`. Les
 * lignes ne sont déplacées que visuellement (`transform`) : l'appelant
 * redessine ou quitte l'écran ensuite. Si `list` quitte le document pendant
 * l'animation, la promesse se résout quand même : l'appelant doit vérifier
 * `list.isConnected` avant d'agir.
 *
 * `signal` permet d'arrêter l'animation aussitôt, minuterie comprise.
 *
 * Résout tout de suite, sans animation, si l'utilisateur a demandé à réduire
 * les animations (`prefers-reduced-motion`).
 */
export function animateDraw(list: HTMLElement, order: number[], signal?: AbortSignal): Promise<void> {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return Promise.resolve();

  const rows = [...list.children] as HTMLElement[];
  const slots = rows.map((row) => row.offsetTop);
  const steps = [...intermediateOrders(order, STEP_MS.length - 1), order];

  return new Promise((resolve) => {
    let step = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    signal?.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
    const next = (): void => {
      if (step === steps.length || !list.isConnected) {
        resolve();
        return;
      }
      const duration = STEP_MS[step];
      steps[step].forEach((from, to) => {
        const row = rows[from];
        row.style.transition = `transform ${Math.round(duration * SLIDE_RATIO)}ms ease-in-out`;
        row.style.transform = `translateY(${slots[to] - slots[from]}px)`;
      });
      step++;
      timer = setTimeout(next, step === steps.length ? duration + FINAL_PAUSE_MS : duration);
    };
    next();
  });
}

/**
 * `count` ordres aléatoires où deux étapes consécutives diffèrent toujours
 * (sinon l'animation marquerait un arrêt), le dernier différant aussi de
 * `order` pour que l'arrivée sur l'ordre tiré se voie.
 */
function intermediateOrders(order: number[], count: number): number[][] {
  const same = (a: number[], b: number[]): boolean => a.every((v, i) => v === b[i]);
  const result: number[][] = [];
  let previous = order.map((_, i) => i);
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const rejected = (candidate: number[]): boolean =>
      same(candidate, previous) || (last && same(candidate, order));
    let candidate = drawOrder(order.length);
    // Quelques essais suffisent ; au pire (Math.random simulé), on garde le candidat.
    for (let tries = 0; tries < 10 && rejected(candidate); tries++) {
      candidate = drawOrder(order.length);
    }
    result.push(candidate);
    previous = candidate;
  }
  return result;
}

/**
 * Tire l'ordre de jeu en plein écran, dans `container` : les joueurs, en
 * grandes étiquettes, se mélangent jusqu'à `order` ({@link animateDraw}), puis,
 * au même endroit, chacun prend son rang et sa couleur pendant
 * {@link REVEAL_MS} ms. `onReveal` est appelée entre les deux.
 *
 * Un toucher pendant le mélange montre l'ordre aussitôt, le suivant ferme ;
 * ceux des {@link TOUCH_DELAY_MS} premières ms sont ignorés (double toucher
 * sur « Commencer »). Même résultat que {@link showReveal}.
 */
export async function drawPlayers(
  container: HTMLElement,
  players: string[],
  order: number[],
  onReveal: () => void,
): Promise<boolean> {
  const shuffled = orderRows(players);
  shuffled.classList.add('shuffling');
  const { panel, title, bar } = openPanel(container, fr.drawing, shuffled);
  fitRows(shuffled);

  const skipped = new AbortController();
  const openedAt = Date.now();
  const skip = (): void => {
    if (Date.now() - openedAt >= TOUCH_DELAY_MS) skipped.abort();
  };
  panel.addEventListener('click', skip);
  await animateDraw(shuffled, order, skipped.signal);
  panel.removeEventListener('click', skip);
  if (!panel.isConnected) return false;

  onReveal();
  title.textContent = fr.playOrder;
  const rows = orderRows(order.map((player) => players[player]));
  shuffled.replaceWith(rows);
  fitRows(rows);
  vibrate();
  [...rows.children].forEach((row, position) =>
    animate(
      row,
      [
        { background: 'var(--row)', color: 'var(--fg)', transform: 'none' },
        { transform: 'scale(1.06)', offset: 0.5 },
        { transform: 'none' },
      ],
      360,
      { delay: position * 120, fill: 'backwards' },
    ),
  );
  // Mélange abrégé d'un toucher : un double toucher ne doit pas fermer l'ordre sans qu'on l'ait lu.
  return closeAfter(panel, bar, REVEAL_MS, skipped.signal.aborted ? TOUCH_DELAY_MS : 0);
}

/** Joueurs en grandes étiquettes, dans cet ordre, chacun à la couleur de sa place. */
function orderRows(players: string[]): HTMLOListElement {
  const list = document.createElement('ol');
  list.className = 'order-rows';
  players.forEach((name, position) => {
    const item = document.createElement('li');
    item.style.setProperty('--color', PLAYER_COLORS[position]);
    const label = document.createElement('span');
    label.textContent = name;
    item.append(label);
    list.append(item);
  });
  return list;
}

/** Réduit chaque nom jusqu'à ce qu'il tienne sur sa ligne. */
function fitRows(list: HTMLElement): void {
  for (const label of list.querySelectorAll('span')) fitText(label, parseFloat(getComputedStyle(label).fontSize));
}

/**
 * Panneau plein écran annonçant un tirage (numéros du Killer) : un titre,
 * `list` (une ligne par joueur) et une barre qui se vide en `ms` millisecondes.
 * Le panneau est ajouté à `container` avant le retour.
 *
 * Se résout avec `true` à la fin du délai ou dès qu'on touche le panneau (il
 * est alors retiré) ; avec `false` si le panneau a quitté le document entre
 * temps (écran quitté) : l'appelant ne doit alors pas lancer la partie.
 *
 * Les touchers des `ignoreMs` premières millisecondes sont sans effet : à
 * régler quand le panneau s'ouvre sous le doigt, qu'un double toucher
 * involontaire fermerait avant qu'on l'ait lu. Au-delà, un toucher pour lequel
 * `onTouch` rend `true` a déjà servi (animation abrégée) et ne ferme pas.
 */
export function showReveal(
  container: HTMLElement,
  titleText: string,
  list: HTMLOListElement,
  ms: number,
  ignoreMs = 0,
  onTouch = (): boolean => false,
): Promise<boolean> {
  const { panel, bar } = openPanel(container, titleText, list);
  return closeAfter(panel, bar, ms, ignoreMs, onTouch);
}

/** Ouvre le panneau d'un tirage, avec le décor du thème et la place de sa barre. */
function openPanel(container: HTMLElement, titleText: string, list: HTMLOListElement) {
  const panel = document.createElement('div');
  panel.className = `order-reveal count-${list.children.length}`;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-labelledby', 'order-reveal-title');

  const title = document.createElement('h2');
  title.id = 'order-reveal-title';
  title.textContent = titleText;
  const bar = document.createElement('div');
  bar.className = 'order-reveal-bar';
  bar.setAttribute('aria-hidden', 'true');
  if (isNoelOn()) panel.append(fullDecor());
  panel.append(title, list, bar);
  container.append(panel);
  return { panel, title, bar };
}

/** Lance la barre et ferme le panneau au bout de `ms` ms ou d'un toucher (voir {@link showReveal}). */
function closeAfter(
  panel: HTMLElement,
  bar: HTMLElement,
  ms: number,
  ignoreMs = 0,
  onTouch = (): boolean => false,
): Promise<boolean> {
  bar.style.animationDuration = `${ms}ms`;
  bar.classList.add('running');
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const shown = panel.isConnected;
      panel.remove();
      resolve(shown);
    };
    const timer = setTimeout(finish, ms);
    const openedAt = Date.now();
    panel.addEventListener('click', () => {
      if (Date.now() - openedAt >= ignoreMs && !onTouch()) finish();
    });
  });
}
