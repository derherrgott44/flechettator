import { describe, expect, it } from 'vitest';
import { moveItem, normalizeNames } from '../../src/ui/players';

describe('normalizeNames', () => {
  it('nettoie, tronque à 8 caractères et remplace les vides par J{n}', () => {
    // Le brief indique « Maximil » (7 caractères) : coquille, la règle est 8 caractères max.
    expect(normalizeNames(['  Léa ', '', 'Maximilien'])).toEqual(['Léa', 'J2', 'Maximili']);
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
