import { describe, expect, it } from 'vitest';
import { fitText } from '../../src/ui/fit';

/** Élément simulé : largeur du texte proportionnelle à la taille de police. */
function fakeLabel(chars: number, available: number): HTMLElement {
  const el = document.createElement('span');
  Object.defineProperty(el, 'clientWidth', { get: () => available });
  Object.defineProperty(el, 'scrollWidth', {
    get: () => Math.ceil(chars * parseFloat(el.style.fontSize) * 0.6),
  });
  return el;
}

describe('fitText', () => {
  it('garde la taille maximale quand le texte tient', () => {
    const el = fakeLabel(3, 66);
    fitText(el);
    expect(el.style.fontSize).toBe('16px');
  });

  it('réduit la police jusqu’à ce que le texte tienne sur une ligne', () => {
    const el = fakeLabel(10, 66); // 10 × 11 × 0,6 = 66 → tient à 11 px
    fitText(el);
    expect(el.style.fontSize).toBe('11px');
  });

  it('s’arrête à la taille minimale si le texte ne tient toujours pas', () => {
    const el = fakeLabel(15, 66);
    fitText(el);
    expect(el.style.fontSize).toBe('11px');
  });
});
