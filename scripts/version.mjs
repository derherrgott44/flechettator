/**
 * Version de l'application affichée sur l'accueil : date du dernier commit
 * (fuseau de son auteur) et son identifiant court, par exemple
 * `2026.12.01-4481bd2`. Elle change à chaque commit sans rien modifier à la
 * main ; plusieurs mises en ligne le même jour restent distinctes.
 *
 * Utilisé par `vite.config.ts`. Hors d'un dépôt git : `inconnue`.
 */
import { execSync } from 'node:child_process';

/** @returns {string} */
export function appVersion() {
  try {
    return execSync('git log -1 --format=%cd-%h --date=format:%Y.%m.%d', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'inconnue';
  }
}
