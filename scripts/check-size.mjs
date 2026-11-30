/**
 * Budget de poids : somme des tailles gzip de tous les fichiers de `dist/`,
 * hors `dist/icons/` (les icônes ne comptent pas dans le budget).
 * Échoue (code de sortie 1) si le total atteint ou dépasse 50 Ko.
 *
 * Usage : `npm run build && npm run check-size`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const DIST_DIR = fileURLToPath(new URL('../dist/', import.meta.url));

/** Budget maximal (exclu), en octets. */
const BUDGET = 50 * 1024;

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

let total = 0;
for (const file of listFiles(DIST_DIR)) {
  const size = gzipSync(readFileSync(file)).length;
  total += size;
  console.log(`${relative(DIST_DIR, file).split(sep).join('/')}\t${size} o`);
}

const ok = total < BUDGET;
console.log(
  `Total gzip (hors icônes) : ${(total / 1024).toFixed(1)} Ko / budget ${BUDGET / 1024} Ko — ${ok ? 'OK' : 'DÉPASSÉ'}`,
);
process.exit(ok ? 0 : 1);
