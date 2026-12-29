import { BOUNCE, animate, canAnimate, countTo } from './effects';

/** Réactions du téléphone au 301 / 501 (versions choisies par le PO sur maquette, 29/12/2026). */

/**
 * Fléchette saisie en cours de volée : elle saute à sa place (`index`) dans
 * `darts`, et le score qui resterait défile de `from` à `to`.
 */
export function throwDart(darts: HTMLElement, index: number, projected: HTMLElement, from: number, to: number): void {
  if (!canAnimate()) return;
  const text = darts.textContent!;
  const parts = text.split(' · ');
  const chip = document.createElement('span');
  chip.className = 'x01-dart';
  chip.textContent = parts[index];
  const before = parts.slice(0, index).map((part) => `${part} · `).join('');
  darts.replaceChildren(before, chip, ...parts.slice(index + 1).map((part) => ` · ${part}`));
  darts.classList.add('thrown');
  const jump = animate(chip, [{ transform: 'scale(2.2)' }, { transform: 'none' }], 300, { easing: BOUNCE })!;
  jump.onfinish = () => {
    // Remplacée entre-temps par une autre fléchette : c'est elle qui remettra tout en place.
    if (!chip.isConnected) return;
    darts.classList.remove('thrown');
    darts.textContent = text;
  };
  if (from === to) return;
  countTo(projected, from, to, 450);
  animate(projected, [{ transform: 'scale(1.35)' }, { transform: 'none' }], 500);
}

/** La main passe : le nom du joueur glisse en place et sa ligne s'avance. */
export function passTurn(row: HTMLElement, name: HTMLElement): void {
  animate(name, [{ transform: 'translateX(30px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 280);
  animate(row, [{ transform: 'scale(0.95)', filter: 'brightness(1.5)' }, { transform: 'none', filter: 'none' }], 380, { easing: BOUNCE });
}
