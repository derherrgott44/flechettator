import { fr } from '../i18n/fr';
import { MAX_CLOCK_START, type GameKind, type Gaps } from '../storage';
import { openDialog } from './dialog';
import { fitText } from './fit';
import { heart } from './icons';
import { nameKey, normalizeNames } from './players';

/**
 * Le handicap d'un joueur porte sur son score de départ (X01), sur les touches
 * qu'il lui faut pour fermer un numéro (Cricket), sur ses vies (Killer) ou sur
 * son premier numéro (Tour de l'horloge) : sa « valeur de départ ». Pas des boutons − et +, et bornes de cette valeur.
 */
const LIMITS: Record<GameKind, { step: number; min: number; max: number }> = {
  x01: { step: 50, min: 101, max: 1001 },
  cricket: { step: 1, min: 2, max: 5 },
  killer: { step: 1, min: 1, max: 5 },
  clock: { step: 1, min: 1, max: MAX_CLOCK_START },
};

/** Précision sous la valeur d'un joueur, quand son écart `gap` n'est pas nul. */
function detailOf(game: GameKind, gap: number): string {
  if (game === 'clock') return fr.handicapEasier;
  if (game !== 'cricket') return signed(gap);
  return gap > 0 ? fr.handicapHarder : fr.handicapEasier;
}

/** Taille du nom d'un joueur dans la fenêtre (px), réduite s'il est long. */
const NAME_PX = 18;

/**
 * Ramène `value` dans les bornes du jeu. Un départ libre `base` qui en sort
 * (50 ou 2000 au 301 / 501) les élargit : sans écart, on part toujours de `base`.
 */
function clamp(game: GameKind, base: number, value: number): number {
  const { min, max } = LIMITS[game];
  return Math.min(Math.max(max, base), Math.max(Math.min(min, base), value));
}

/** Valeur de départ du joueur `name` : celle de la partie (`base`) et son écart mémorisé. */
function startValue(game: GameKind, base: number, name: string, gaps: Gaps): number {
  return clamp(game, base, base + (gaps.get(nameKey(name)) ?? 0));
}

/**
 * Valeur de départ de chaque joueur de `names`, dans leur ordre ; `undefined` si
 * tous partent de `base` ou s'il n'y a qu'un joueur, le handicap n'ayant alors
 * pas de sens.
 */
export function startValues(
  game: GameKind,
  base: number,
  names: readonly string[],
  gaps: Gaps,
): number[] | undefined {
  if (names.length < 2) return undefined;
  const values = names.map((name) => startValue(game, base, name, gaps));
  return values.some((value) => value !== base) ? values : undefined;
}

/** Écart signé (« −100 », « +50 »), avec le vrai signe moins. */
function signed(gap: number): string {
  return gap < 0 ? `−${-gap}` : `+${gap}`;
}

/**
 * Joueurs qui ont un handicap et leur écart (« Léa −100 · Zoé −200 »), ou leurs
 * touches au Cricket (« Tom 5 touches ») et leur premier numéro au Tour de
 * l'horloge (« Zoé part du 5 ») ; vide si aucun.
 */
export function handicapSummary(game: GameKind, base: number, names: readonly string[], gaps: Gaps): string {
  const values = startValues(game, base, names, gaps) ?? [];
  const text = (value: number): string =>
    game === 'cricket' ? fr.touches(value) : game === 'clock' ? fr.startsAt(value) : signed(value - base);
  return values
    .flatMap((value, i) => (value === base ? [] : [`${names[i].trim()} ${text(value)}`]))
    .join(' · ');
}

/**
 * Fenêtre de réglage : une ligne par joueur de `names` (tous nommés et
 * différents), avec −, sa valeur de départ et +. Chaque changement s'applique
 * tout de suite : `onChange` reçoit tous les écarts, ceux des joueurs absents
 * compris. « Tout le monde à égalité » remet à zéro les seuls joueurs présents.
 */
export function openHandicap(
  game: GameKind,
  base: number,
  names: readonly string[],
  gaps: Gaps,
  onChange: (gaps: Gaps) => void,
): void {
  let current = gaps;
  const updates: (() => void)[] = [];
  /** Donne à chaque joueur de `values` son écart ; un écart nul n'est pas gardé. */
  const change = (values: readonly (readonly [string, number])[]): void => {
    const next = new Map(current);
    for (const [name, gap] of values) {
      if (gap === 0) next.delete(nameKey(name));
      else next.set(nameKey(name), gap);
    }
    current = next;
    for (const update of updates) update();
    onChange(current);
  };

  const list = document.createElement('ul');
  list.className = 'handicap-list';
  const labels = normalizeNames([...names]).map((name) => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.className = 'handicap-name';
    label.textContent = name;
    const value = document.createElement('output');
    const move = (direction: -1 | 1): HTMLButtonElement => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'button';
      el.textContent = direction < 0 ? '−' : '+';
      el.setAttribute('aria-label', direction < 0 ? fr.handicapLess(name) : fr.handicapMore(name));
      const target = (): number =>
        clamp(game, base, startValue(game, base, name, current) + direction * LIMITS[game].step);
      el.addEventListener('click', () => change([[name, target() - base]]));
      updates.push(() => {
        el.disabled = target() === startValue(game, base, name, current);
      });
      return el;
    };
    updates.push(() => {
      const now = startValue(game, base, name, current);
      const detail = document.createElement('small');
      if (game === 'killer') detail.append(...Array.from({ length: now }, heart));
      else if (now !== base) detail.textContent = detailOf(game, now - base);
      value.replaceChildren(String(now), detail);
    });
    row.append(label, move(-1), value, move(1));
    list.append(row);
    return label;
  });
  for (const update of updates) update();

  const close = openDialog({
    title: fr.handicap,
    message: game === 'cricket' ? fr.handicapClose : game === 'clock' ? fr.handicapClock : undefined,
    content: list,
    actions: [
      { label: fr.handicapDone, kind: 'primary', id: 'handicap-done', onSelect: () => close() },
      { label: fr.handicapReset, id: 'handicap-reset', onSelect: () => change(names.map((name) => [name, 0])) },
    ],
  });
  // Le focus va à « C'est bon », en bas : sur un petit écran, la liste se lit quand même depuis le haut.
  list.closest('.dialog')!.scrollTop = 0;
  // Une fois la fenêtre dans la page : un nom long reste entier, en plus petit.
  for (const label of labels) fitText(label, NAME_PX);
}
