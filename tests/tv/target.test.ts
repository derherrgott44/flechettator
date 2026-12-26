import { describe, expect, it } from 'vitest';
import { landingPoint, targetSvg } from '../../src/tv/target';
import { PLAYER_COLORS } from '../../src/ui/player-colors';
import type { Dart } from '../../src/x01/types';

const COLOR = '#4da3ff';

function dart(segment: number, multiplier: Dart['multiplier'] = 1): Dart {
  return { kind: 'dart', segment, multiplier };
}

function draw(thrown: Dart[], aim: Dart[]): SVGSVGElement {
  return targetSvg({ thrown, aim, color: COLOR });
}

function zone(svg: SVGSVGElement, name: string): SVGElement {
  const found = svg.querySelectorAll<SVGElement>(`[data-zone="${name}"]`);
  expect(found, `zone ${name}`).toHaveLength(1);
  return found[0];
}

/** Zones marquées, avec leur classe et leur ordre (« T19 aim 1 »). */
function marks(svg: SVGSVGElement): string[] {
  return [...svg.querySelectorAll<SVGElement>('.aim[data-zone], .thrown, .thrown-twice, .thrown-thrice')]
    .map((z) => [z.dataset.zone, z.getAttribute('class'), z.dataset.order].filter(Boolean).join(' '))
    .sort();
}

describe('cible de la télé', () => {
  it('dessine une fois chaque zone : simples, doubles, triples, 25 et bull', () => {
    const svg = draw([], []);
    const zones = [...svg.querySelectorAll<SVGElement>('[data-zone]')].map((z) => z.dataset.zone);
    expect(zones).toHaveLength(62);
    expect(new Set(zones).size).toBe(62);
    for (const name of ['20', 'D20', 'T20', '1', '25', 'Bull']) expect(zones).toContain(name);
  });

  it.each<[string, Dart[], Dart[], string[], boolean]>([
    ['rien', [], [], [], false],
    ['T20 lancée, finish T19 D12', [dart(20, 3)], [dart(19, 3), dart(12, 2)], ['D12 aim 2', 'T19 aim 1', 'T20 thrown'], true],
    ['T19 deux fois', [dart(19, 3), dart(19, 3)], [], ['T19 thrown-twice'], true],
    ['T19 trois fois', [dart(19, 3), dart(19, 3), dart(19, 3)], [], ['T19 thrown-thrice'], true],
    ['zone lancée et à viser', [dart(20, 3)], [dart(20, 3), dart(25, 2)], ['Bull aim 2', 'T20 aim 1'], true],
    ['même zone deux fois à viser', [], [dart(20, 3), dart(20, 3), dart(20, 2)], ['D20 aim 3', 'T20 aim 1 2'], true],
    ['25 et bull lancés', [dart(25), dart(25, 2)], [], ['25 thrown', 'Bull thrown'], true],
    ['raté', [dart(0)], [], [], false],
  ])('%s', (_, thrown, aim, expected, dimmed) => {
    const svg = draw(thrown, aim);
    expect(marks(svg)).toEqual(expected);
    expect(svg.classList.contains('dimmed')).toBe(dimmed);
  });

  it('écrit les numéros d’ordre sur les zones à viser', () => {
    const svg = draw([], [dart(20, 3), dart(20, 3), dart(20, 2)]);
    expect([...svg.querySelectorAll('.tv-target-order')].map((t) => t.textContent).sort()).toEqual(['1 2', '3']);
  });

  it('colore une zone touchée, plus clair si elle l’est deux fois', () => {
    expect(zone(draw([dart(19, 3)], []), 'T19').getAttribute('fill')).toBe(COLOR);
    expect(zone(draw([dart(19, 3), dart(19, 3)], []), 'T19').getAttribute('fill')).toBe('#9dccff');
  });

  it.each(PLAYER_COLORS)('une, deux puis trois fois : trois teintes de plus en plus claires, %s', (color) => {
    const luminance = (count: number): number => {
      const thrown = Array.from({ length: count }, () => dart(19, 3));
      const fill = zone(targetSvg({ thrown, aim: [], color }), 'T19').getAttribute('fill')!;
      const [red, green, blue] = [1, 3, 5].map((i) => parseInt(fill.slice(i, i + 2), 16));
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    expect(luminance(2) - luminance(1)).toBeGreaterThan(25);
    expect(luminance(3) - luminance(2)).toBeGreaterThan(25);
  });

  it('un simple touché couvre ses deux parties, de part et d’autre du triple', () => {
    expect(zone(draw([dart(5)], []), '5').querySelectorAll('path')).toHaveLength(2);
  });

  it.each<[string, Dart[], Dart[]]>([
    ['25 puis bull', [dart(25), dart(25, 2)], []],
    ['bull puis 25', [dart(25, 2), dart(25)], []],
    ['25 à viser, bull lancé', [dart(25, 2)], [dart(25)]],
  ])('le bull reste visible devant le 25 : %s', (_, thrown, aim) => {
    const svg = draw(thrown, aim);
    const order = zone(svg, '25').compareDocumentPosition(zone(svg, 'Bull'));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('point d’arrivée d’une fléchette', () => {
  it.each<[string, Dart, [number, number]]>([
    ['simple : partie extérieure', dart(20), [0, -131]],
    ['double', dart(6, 2), [162.5, 0]],
    ['triple', dart(3, 3), [0, 100]],
    ['triple d’un secteur en biais', dart(18, 3), [58.78, -80.9]],
    ['bull', dart(25, 2), [0, 0]],
  ])('%s', (_, thrown, expected) => {
    const [x, y] = landingPoint(thrown);
    expect(x).toBeCloseTo(expected[0], 1);
    expect(y).toBeCloseTo(expected[1], 1);
  });

  it('25 : dans l’anneau, à côté du bull', () => {
    const radius = Math.hypot(...landingPoint(dart(25)));
    expect(radius).toBeGreaterThan(7);
    expect(radius).toBeLessThan(16);
  });

  it('raté : sur le bord noir, hors des doubles', () => {
    const radius = Math.hypot(...landingPoint(dart(0)));
    expect(radius).toBeGreaterThan(171);
    expect(radius).toBeLessThan(203);
  });
});
