import { loadNoel } from './storage';

/** Couleur de la barre du navigateur : gris de l'application, ou haut du ciel de nuit (voir `noel.css`). */
const BAR_COLOR = '#2b2d33';
const NOEL_BAR_COLOR = '#101d49';

/** Vrai du 1er décembre au 6 janvier inclus, à la date locale. */
export function isNoelSeason(date = new Date()): boolean {
  const month = date.getMonth();
  return month === 11 || (month === 0 && date.getDate() <= 6);
}

/** Thème actif sur ce téléphone : période, et pas coupé par l'utilisateur. */
export function isNoelOn(): boolean {
  return isNoelSeason() && loadNoel();
}

/**
 * Pose ou retire la classe `noel` sur `<html>`, dont dépendent les feuilles de
 * style, et la couleur de la barre du navigateur (`theme-color`). Les dessins
 * sont ajoutés par chaque écran.
 */
export function applyNoel(on: boolean): void {
  document.documentElement.classList.toggle('noel', on);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', on ? NOEL_BAR_COLOR : BAR_COLOR);
}
