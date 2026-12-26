import { dartLabel, dartValue, isDouble } from './engine';
import type { Dart } from './types';

/** Nombre maximal de finishes proposés. */
export const MAX_FINISHES = 3;

/** Plus grande valeur d'une fléchette (T20). */
const MAX_DART = 60;
/** Note ajoutée par fléchette au-delà de la première. */
const EXTRA_DART_COST = 10;
/** Écart de note avec le mieux noté au-delà duquel un finish est écarté. */
const MAX_GAP = 14;

/** Finish et sa note : plus elle est basse, meilleur est le choix. */
interface RatedRoute {
  route: Dart[];
  score: number;
}

function dart(segment: number, multiplier: Dart['multiplier']): Dart {
  return { kind: 'dart', segment, multiplier };
}

/** Les 62 cibles, par valeur décroissante. */
const TARGETS: readonly Dart[] = [
  ...Array.from({ length: 20 }, (_, i) => [dart(i + 1, 1), dart(i + 1, 2), dart(i + 1, 3)]).flat(),
  dart(25, 1),
  dart(25, 2),
].sort((a, b) => dartValue(b) - dartValue(a));

/** Cibles par valeur, pour trouver sans parcours celles qui terminent. */
const TARGETS_BY_VALUE = new Map<number, Dart[]>();
for (const d of TARGETS) TARGETS_BY_VALUE.set(dartValue(d), [...(TARGETS_BY_VALUE.get(dartValue(d)) ?? []), d]);

/**
 * Premiers choix imposés en sortie double, par score restant : le calcul leur
 * préférerait un autre chemin.
 */
const FORCED_ROUTES: ReadonlyMap<number, readonly Dart[]> = new Map([
  [7, [dart(3, 1), dart(2, 2)]],
  [61, [dart(25, 1), dart(18, 2)]],
  [82, [dart(25, 2), dart(16, 2)]],
  [121, [dart(20, 3), dart(11, 3), dart(14, 2)]],
  [124, [dart(20, 3), dart(14, 3), dart(11, 2)]],
  [126, [dart(19, 3), dart(19, 3), dart(6, 2)]],
  [130, [dart(20, 3), dart(20, 3), dart(5, 2)]],
  [132, [dart(25, 2), dart(14, 3), dart(20, 2)]],
  [134, [dart(20, 3), dart(14, 3), dart(16, 2)]],
  [135, [dart(25, 2), dart(15, 3), dart(20, 2)]],
  [142, [dart(20, 3), dart(14, 3), dart(20, 2)]],
  [145, [dart(20, 3), dart(15, 3), dart(20, 2)]],
  [148, [dart(20, 3), dart(16, 3), dart(20, 2)]],
]);

/** Notes des doubles en dernière fléchette, par numéro (25 = bull central). */
const FINAL_DOUBLE_SCORES: Readonly<Record<number, number>> = {
  20: 0, 16: 0, 18: 1, 12: 2, 10: 2, 8: 2, 14: 4, 19: 5, 17: 5, 15: 5, 6: 5,
  13: 6, 11: 6, 9: 6, 4: 7, 7: 8, 5: 9, 3: 10, 2: 11, 1: 13, 25: 14,
};

/** Notes des triples les plus joués en préparation, par numéro. */
const TOP_TRIPLE_SCORES: Readonly<Record<number, number>> = { 20: 2, 19: 2.5, 18: 2.6, 17: 3 };

/** Note d'une fléchette de préparation. */
function setupScore(d: Dart): number {
  if (d.segment === 25) return isDouble(d) ? 14 : 9;
  if (d.multiplier === 1) return 1;
  if (d.multiplier === 2) return 12;
  return TOP_TRIPLE_SCORES[d.segment] ?? (d.segment >= 10 ? 5 : 9);
}

/** Note de la dernière fléchette ; en sortie simple, elle peut ne pas être un double. */
function finalScore(d: Dart): number {
  return isDouble(d) ? FINAL_DOUBLE_SCORES[d.segment] : setupScore(d);
}

/**
 * Tous les chemins notés qui amènent `remaining` à zéro en `dartsLeft`
 * fléchettes au plus. Les préparations sont prises dans l'ordre de
 * {@link TARGETS}, à partir de l'index `from` : un seul ordre par combinaison,
 * la plus forte d'abord.
 */
function findRoutes(remaining: number, dartsLeft: number, doubleOut: boolean, from = 0): RatedRoute[] {
  if (remaining < 1 || remaining > MAX_DART * dartsLeft) return [];
  const found: RatedRoute[] = (TARGETS_BY_VALUE.get(remaining) ?? [])
    .filter((d) => !doubleOut || isDouble(d))
    .map((d) => ({ route: [d], score: finalScore(d) }));
  if (dartsLeft === 1) return found;
  for (let i = from; i < TARGETS.length; i++) {
    const setup = TARGETS[i];
    for (const next of findRoutes(remaining - dartValue(setup), dartsLeft - 1, doubleOut, i)) {
      found.push({ route: [setup, ...next.route], score: EXTRA_DART_COST + setupScore(setup) + next.score });
    }
  }
  return found;
}

/**
 * Garde un seul ordre par ensemble de fléchettes : le mieux noté et, à note
 * égale, le premier trouvé par {@link findRoutes}, donc la plus forte d'abord.
 */
function withoutPermutations(routes: readonly RatedRoute[]): RatedRoute[] {
  const best = new Map<string, RatedRoute>();
  for (const r of routes) {
    const key = r.route.map(dartLabel).sort().join(' ');
    const known = best.get(key);
    if (!known || r.score < known.score) best.set(key, r);
  }
  return [...best.values()];
}

/** Meilleure note d'abord ; à note égale, la dernière fléchette la plus forte (D20 avant D16). */
function compareRoutes(a: RatedRoute, b: RatedRoute): number {
  return a.score - b.score || dartValue(b.route[b.route.length - 1]) - dartValue(a.route[a.route.length - 1]);
}

/**
 * Finishes à proposer pour un score restant, le meilleur en premier
 * ({@link MAX_FINISHES} au plus, `[]` si aucun n'est possible).
 *
 * Le premier est le choix imposé s'il existe ({@link FORCED_ROUTES}) et tient
 * dans `dartsLeft`, sinon le mieux noté. Les suivants, sans être nettement
 * moins bons que le mieux noté, finissent si possible sur une autre fléchette,
 * à défaut commencent par une autre. En sortie simple, les mêmes fléchettes
 * dans un autre ordre ne font qu'un choix.
 *
 * @param dartsLeft fléchettes restant dans la volée (1 à 3)
 * @param doubleOut vrai si la dernière fléchette doit être un double ou le bull central
 */
export function suggestFinishes(remaining: number, dartsLeft: number, doubleOut: boolean): Dart[][] {
  const routes = findRoutes(remaining, dartsLeft, doubleOut);
  // En sortie double, l'ordre compte : il change le double final (D20 D16 ou D16 D20).
  const rated = (doubleOut ? routes : withoutPermutations(routes)).sort(compareRoutes);
  if (rated.length === 0) return [];

  const forcedRoute = doubleOut ? FORCED_ROUTES.get(remaining) : undefined;
  const forcedLabel = forcedRoute && finishLabel(forcedRoute);
  // Introuvable s'il compte plus de fléchettes qu'il n'en reste.
  const first = rated.find((r) => finishLabel(r.route) === forcedLabel) ?? rated[0];
  const others = rated.filter((r) => r !== first && r.score <= rated[0].score + MAX_GAP);

  const chosen = [first];
  /** Complète les choix avec des chemins dont la fléchette `pick` est inédite. */
  const complete = (pick: (route: Dart[]) => Dart): void => {
    for (const candidate of others) {
      if (chosen.length === MAX_FINISHES) return;
      const label = dartLabel(pick(candidate.route));
      if (chosen.every((c) => dartLabel(pick(c.route)) !== label)) chosen.push(candidate);
    }
  };
  complete((route) => route[route.length - 1]);
  complete((route) => route[0]);

  const rest = chosen.slice(1).sort(compareRoutes);
  return [first, ...rest].map((r) => r.route);
}

/** Libellé d'un finish : « T20 T20 Bull » (le bull central y est écrit « Bull », pas « 50 »). */
export function finishLabel(route: readonly Dart[]): string {
  return route.map((d) => (d.segment === 25 && isDouble(d) ? 'Bull' : dartLabel(d))).join(' ');
}
