import { describe, expect, it } from 'vitest';
import { BOARD_ORDER, boardPreview } from '../../src/ui/board';

/** Angle (degrés, 0 = haut, sens horaire) de la position d'un texte de la cible. */
function angleOf(text: SVGTextElement): number {
  const x = Number(text.getAttribute('x'));
  const y = Number(text.getAttribute('y'));
  return (Math.round((Math.atan2(x, -y) * 180) / Math.PI) + 360) % 360;
}

function numberLabel(svg: SVGSVGElement, n: number): SVGTextElement {
  const label = [...svg.querySelectorAll<SVGTextElement>('text')].find((t) => t.textContent === String(n));
  if (!label) throw new Error(`numéro absent : ${n}`);
  return label;
}

describe('aperçu sur une cible', () => {
  it('ordre réel des numéros, 20 en haut, sens horaire', () => {
    expect(BOARD_ORDER).toEqual([20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]);
  });

  it('place chaque numéro à son angle réel', () => {
    const svg = boardPreview([]);
    expect(angleOf(numberLabel(svg, 20))).toBe(0);
    expect(angleOf(numberLabel(svg, 6))).toBe(90);
    expect(angleOf(numberLabel(svg, 3))).toBe(180);
    expect(angleOf(numberLabel(svg, 11))).toBe(270);
    expect(angleOf(numberLabel(svg, 1))).toBe(18);
  });

  it('20 secteurs et le Bull, décoratifs pour les lecteurs d’écran', () => {
    const svg = boardPreview([]);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.querySelectorAll('[data-target]')).toHaveLength(21);
    expect(svg.querySelector('[data-target="25"]')?.tagName).toBe('circle');
  });

  it('met en rouge les cases choisies, secteurs et numéros', () => {
    const svg = boardPreview([20, 3, 25]);
    const on = [...svg.querySelectorAll('.board-sector.on')].map((s) => s.getAttribute('data-target'));
    expect(on.sort()).toEqual(['20', '25', '3']);
    expect(numberLabel(svg, 20).classList.contains('on')).toBe(true);
    expect(numberLabel(svg, 3).classList.contains('on')).toBe(true);
    expect(numberLabel(svg, 19).classList.contains('on')).toBe(false);
  });

  it('alterne secteurs sombres et clairs hors sélection', () => {
    const svg = boardPreview([]);
    expect(svg.querySelector('[data-target="20"]')?.classList.contains('dark')).toBe(true);
    expect(svg.querySelector('[data-target="1"]')?.classList.contains('light')).toBe(true);
  });
});
