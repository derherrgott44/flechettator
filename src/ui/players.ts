/** Longueur maximale d'un nom de joueur. */
export const MAX_NAME_LENGTH = 15;

/**
 * Prépare les noms saisis pour la partie : espaces de bord retirés, nom tronqué
 * à 15 caractères. Un champ vide (ou fait d'espaces) donne `''` : chaque joueur
 * doit avoir un nom, la préparation ne lance pas la partie sans.
 */
export function normalizeNames(raw: string[]): string[] {
  return raw.map((name) => name.trim().slice(0, MAX_NAME_LENGTH));
}

/**
 * Clé de comparaison d'un nom : espaces de bord retirés, sans tenir compte de
 * la casse (« tom » et « Tom » désignent le même joueur, comme pour les
 * joueurs récents).
 */
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

/** Indices des noms (non vides) portés par plusieurs joueurs, au sens de {@link nameKey}. */
export function duplicateIndices(names: string[]): Set<number> {
  const byKey = new Map<string, number[]>();
  names.forEach((name, i) => {
    const key = nameKey(name);
    if (key === '') return;
    byKey.set(key, [...(byKey.get(key) ?? []), i]);
  });
  return new Set([...byKey.values()].filter((list) => list.length > 1).flat());
}

/** Renvoie une copie de `list` où l'élément d'indice `from` est déplacé à l'indice `to`. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const copy = [...list];
  const [item] = copy.splice(from, 1);
  copy.splice(to, 0, item);
  return copy;
}

/**
 * Renvoie une copie de `list` mélangée uniformément (Fisher-Yates) : chaque
 * ordre a la même probabilité. `random` renvoie un nombre de [0, 1[ comme
 * `Math.random` (remplaçable pour les tests). La liste d'origine n'est pas
 * modifiée.
 */
export function shuffle<T>(list: T[], random: () => number = Math.random): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
