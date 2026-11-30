import { describe, expect, it } from 'vitest';
import { moveItem, normalizeNames, shuffle } from '../../src/ui/players';

describe('normalizeNames', () => {
  it('nettoie, tronque à 15 caractères et remplace les vides par J{n}', () => {
    expect(normalizeNames(['  Léa ', '', 'Maximilien', 'Jean-Christophe-Marie'])).toEqual([
      'Léa',
      'J2',
      'Maximilien',
      'Jean-Christophe',
    ]);
  });

  it('considère un nom fait d’espaces comme vide', () => {
    expect(normalizeNames(['   ', 'Tom'])).toEqual(['J1', 'Tom']);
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
