import { describe, expect, it } from 'vitest';
import { duplicateIndices, moveItem, normalizeNames, shuffle } from '../../src/ui/players';

describe('normalizeNames', () => {
  it('nettoie et tronque à 15 caractères, sans inventer de nom', () => {
    expect(normalizeNames(['  Léa ', '', 'Maximilien', 'Jean-Christophe-Marie'])).toEqual([
      'Léa',
      '',
      'Maximilien',
      'Jean-Christophe',
    ]);
  });

  it('ramène un nom fait d’espaces à une chaîne vide', () => {
    expect(normalizeNames(['   ', 'Tom'])).toEqual(['', 'Tom']);
  });
});

describe('duplicateIndices', () => {
  it('repère les noms en double sans tenir compte de la casse ni des espaces', () => {
    expect([...duplicateIndices(['Léa', 'Tom', ' tom ', 'Max'])]).toEqual([1, 2]);
  });

  it('ignore les champs vides et les noms uniques', () => {
    expect(duplicateIndices(['', '  ', 'Léa', 'Lea']).size).toBe(0);
  });
});

describe('moveItem', () => {
  it('déplace un élément vers la fin', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
  });

  it('déplace un élément vers le début sans modifier la liste d’origine', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
});

describe('shuffle', () => {
  it('mélange une copie sans modifier la liste d’origine', () => {
    const list = ['a', 'b', 'c'];
    // random() = 0 : chaque position reçoit l'élément d'indice 0 (Fisher-Yates).
    expect(shuffle(list, () => 0)).toEqual(['b', 'c', 'a']);
    expect(list).toEqual(['a', 'b', 'c']);
  });

  it('peut produire chacun des ordres possibles, une fois par tirage distinct (uniforme)', () => {
    // Pour 3 éléments, Fisher-Yates fait 2 tirages : 3 × 2 = 6 combinaisons,
    // qui doivent donner les 6 permutations, chacune une seule fois.
    const seen = new Set<string>();
    for (const first of [0, 1, 2]) {
      for (const second of [0, 1]) {
        const draws = [first / 3, second / 2];
        seen.add(shuffle(['a', 'b', 'c'], () => draws.shift()!).join(''));
      }
    }
    expect([...seen].sort()).toEqual(['abc', 'acb', 'bac', 'bca', 'cab', 'cba']);
  });

  it('renvoie une copie pour une liste de 0 ou 1 élément', () => {
    expect(shuffle([])).toEqual([]);
    const one = ['a'];
    const result = shuffle(one);
    expect(result).toEqual(['a']);
    expect(result).not.toBe(one);
  });
});
