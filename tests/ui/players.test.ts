import { describe, expect, it } from 'vitest';
import { moveItem, normalizeNames } from '../../src/ui/players';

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
