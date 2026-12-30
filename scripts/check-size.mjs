/**
 * Budgets de poids : somme des tailles gzip des fichiers de `dist/`, hors
 * `dist/icons/` (les icônes ne comptent pas), séparée en quatre :
 * - l'application, code partagé avec la télé compris : moins de 50 Ko ;
 * - l'écran du Tour de l'horloge (`assets/clock-*`), chargé à part quand on
 *   joue : moins de 10 Ko ;
 * - ce qui ne sert qu'à la télé (`tv/`, `assets/tv-*`, `assets/peer-*`), sans
 *   les animations du Killer : moins de 50 Ko ;
 * - les animations du Killer (`assets/tv-killer-*`), que la télé charge à
 *   part : moins de 40 Ko.
 *
 * Échoue (code de sortie 1) si un budget est atteint ou dépassé, si le fichier
 * des animations manque (il serait alors compté avec le reste), ou si un
 * fichier de la télé serait téléchargé d'office : cité par le service worker,
 * par le HTML de l'application ou par un import statique de ses scripts (les
 * `import()`, faits à la demande, sont permis).
 *
 * Usage : `npm run build && npm run check-size`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const DIST_DIR = fileURLToPath(new URL('../dist/', import.meta.url));

/** Budgets maximaux (exclus), en octets. */
const APP_BUDGET = 50 * 1024;
const CLOCK_BUDGET = 10 * 1024;
const TV_BUDGET = 50 * 1024;
const KILLER_BUDGET = 40 * 1024;

/** Fichiers qui ne servent qu'à la télé (chemins relatifs à `dist/`). */
const TV_FILE = /^(tv\/|assets\/(tv|peer)-)/;
/** Écran du Tour de l'horloge, hors du chargement de l'application (noms de ses modules). */
const CLOCK_FILE = /^assets\/clock-/;
/** Parmi eux, les animations du Killer (nom donné par vite.config.ts). */
const KILLER_FILE = /^assets\/tv-killer-/;

/** `import … from "x"`, `import "x"` et `export … from "x"`, mais pas `import("x")`. */
const STATIC_IMPORT = /\b(?:import\s*(?:[\w$*{][^"'();.]*?\bfrom\s*)?|export\s*[*{][^"'();.]*?\bfrom\s*)["']([^"']+)["']/g;

/** Fichiers chargés avec la page de l'application : cités par son HTML, puis imports statiques de proche en proche. */
function loadedWithApp() {
  const html = readFileSync(join(DIST_DIR, 'index.html'), 'utf8');
  const loaded = new Set([...html.matchAll(/assets\/[^"'\s>]+/g)].map(([file]) => file));
  // Un `Set` parcouru visite aussi les fichiers ajoutés en route.
  for (const file of loaded) {
    if (!file.endsWith('.js')) continue;
    const code = readFileSync(join(DIST_DIR, file), 'utf8');
    for (const [, path] of code.matchAll(STATIC_IMPORT)) loaded.add(posix.join(posix.dirname(file), path));
  }
  return [...loaded];
}

/** Liste récursive des fichiers de `dir`, en ignorant `dist/icons/`. */
function listFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return relative(DIST_DIR, path) === 'icons' ? [] : listFiles(path);
    }
    return [path];
  });
}

/** Affiche le poids de chaque fichier et le total ; vrai si le budget est tenu. */
function checkBudget(label, files, budget) {
  let total = 0;
  for (const file of files) {
    const size = gzipSync(readFileSync(join(DIST_DIR, file))).length;
    total += size;
    console.log(`${file}\t${size} o`);
  }
  const ok = total < budget;
  console.log(
    `${label}, total gzip (hors icônes) : ${(total / 1024).toFixed(1)} Ko / budget ${budget / 1024} Ko — ${ok ? 'OK' : 'DÉPASSÉ'}\n`,
  );
  return ok;
}

const files = listFiles(DIST_DIR).map((file) => relative(DIST_DIR, file).split(sep).join('/'));
const tvFiles = files.filter((file) => TV_FILE.test(file));
const appOk = checkBudget('Application', files.filter((file) => !TV_FILE.test(file) && !CLOCK_FILE.test(file)), APP_BUDGET);
const clockFiles = files.filter((file) => CLOCK_FILE.test(file));
const clockOk = checkBudget('Tour de l’horloge', clockFiles, CLOCK_BUDGET);
const tvOk = checkBudget('Télé', tvFiles.filter((file) => !KILLER_FILE.test(file)), TV_BUDGET);
const killerFiles = tvFiles.filter((file) => KILLER_FILE.test(file));
const killerOk = checkBudget('Animations du Killer', killerFiles, KILLER_BUDGET);
if (killerFiles.length === 0) console.log('Fichier assets/tv-killer-* absent — INTERDIT');

const serviceWorker = readFileSync(join(DIST_DIR, 'sw.js'), 'utf8');
const precached = tvFiles.filter((file) => serviceWorker.includes(file));
if (precached.length > 0) console.log(`Fichiers de la télé cités par sw.js : ${precached.join(', ')} — INTERDIT`);

const preloaded = loadedWithApp().filter((file) => TV_FILE.test(file));
if (preloaded.length > 0) console.log(`Fichiers de la télé chargés avec l'application : ${preloaded.join(', ')} — INTERDIT`);

const clockLoaded = loadedWithApp().filter((file) => CLOCK_FILE.test(file));
if (clockLoaded.length > 0) console.log(`Tour de l’horloge chargé avec l’application : ${clockLoaded.join(', ')} — INTERDIT`);

const budgetsOk = clockLoaded.length === 0 && clockFiles.length > 0 && clockOk && appOk && tvOk && killerOk && killerFiles.length > 0;
process.exit(budgetsOk && precached.length === 0 && preloaded.length === 0 ? 0 : 1);
