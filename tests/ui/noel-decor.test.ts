import { describe, expect, it } from 'vitest';
import { garland, snow } from '../../src/ui/noel-decor';

describe('garland', () => {
  it('quatre ampoules par feston, réparties en deux groupes', () => {
    const svg = garland(960, 6, 9);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('width')).toBe('960');
    const groups = [...svg.querySelectorAll('.bulbs')];
    expect(groups.map((group) => group.querySelectorAll('ellipse').length)).toEqual([12, 12]);
  });

  it('quatre couleurs en boucle, les mêmes sur chaque feston', () => {
    const [even, odd] = [...garland(960, 6, 9).querySelectorAll('.bulbs')].map((group) =>
      [...group.querySelectorAll('ellipse')].map((bulb) => bulb.getAttribute('fill')),
    );
    expect(even).toEqual(Array(6).fill(['#ff5a68', '#ffb52e']).flat());
    expect(odd).toEqual(Array(6).fill(['#4da3ff', '#3ecf8e']).flat());
  });

  it('aucune ampoule coupée par les bords du dessin', () => {
    const svg = garland(360, 3, 20);
    const height = Number(svg.getAttribute('height'));
    for (const halo of svg.querySelectorAll('circle')) {
      const [cx, cy, r] = ['cx', 'cy', 'r'].map((name) => Number(halo.getAttribute(name)));
      expect(cx - r).toBeGreaterThanOrEqual(0);
      expect(cx + r).toBeLessThanOrEqual(360);
      expect(cy + r).toBeLessThanOrEqual(height);
    }
  });
});

describe('snow', () => {
  it('calques décoratifs, chacun avec sa propre durée de chute', () => {
    const el = snow();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    const durations = [...el.querySelectorAll<HTMLElement>('.snow-layer')].map((layer) =>
      layer.style.getPropertyValue('--fall'),
    );
    expect(durations.length).toBeGreaterThan(1);
    expect(new Set(durations).size).toBe(durations.length);
    expect(el.querySelector('canvas')).toBeNull();
  });
});
