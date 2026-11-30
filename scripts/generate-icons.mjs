/**
 * Génère les icônes PNG de l'application dans `public/icons/` :
 * une cible de fléchettes (anneaux concentriques, centre rouge) sur le fond
 * sombre de l'application. Sans dépendance : rastérisation et encodage PNG
 * faits ici (node:zlib).
 *
 * Usage : `node scripts/generate-icons.mjs` (à relancer si le motif change).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT_DIR = new URL('../public/icons/', import.meta.url);

const BACKGROUND = [0x2b, 0x2d, 0x33];

/** Anneaux du plus grand au plus petit : rayon relatif au rayon de la cible, couleur. */
const RINGS = [
  [1, [0xf2, 0xf2, 0xf2]],
  [0.9, [0x1f, 0x20, 0x25]],
  [0.72, [0xe0, 0x10, 0x2a]],
  [0.6, [0x1f, 0x20, 0x25]],
  [0.4, [0xf2, 0xf2, 0xf2]],
  [0.3, [0x1f, 0x20, 0x25]],
  [0.18, [0xe0, 0x10, 0x2a]],
];

/** Sous-échantillons par axe pour lisser les bords des cercles. */
const SUPERSAMPLING = 4;

/** Couleur du point (x, y) : celle du plus petit anneau qui le contient, sinon le fond. */
function colorAt(x, y, center, radius) {
  const distance = Math.hypot(x - center, y - center) / radius;
  let color = BACKGROUND;
  for (const [r, c] of RINGS) {
    if (distance <= r) color = c;
  }
  return color;
}

/**
 * Pixels RVB de l'icône carrée de `size` px ; `radiusRatio` est le rayon de
 * la cible rapporté à la taille (≤ 0,4 pour rester dans la zone sûre des
 * icônes « maskable »).
 */
function render(size, radiusRatio) {
  const center = size / 2;
  const radius = size * radiusRatio;
  const pixels = Buffer.alloc(size * size * 3);
  const step = 1 / SUPERSAMPLING;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      for (let sy = 0; sy < SUPERSAMPLING; sy++) {
        for (let sx = 0; sx < SUPERSAMPLING; sx++) {
          const c = colorAt(x + (sx + 0.5) * step, y + (sy + 0.5) * step, center, radius);
          for (let i = 0; i < 3; i++) sum[i] += c[i];
        }
      }
      const offset = (y * size + x) * 3;
      for (let i = 0; i < 3; i++) pixels[offset + i] = Math.round(sum[i] / SUPERSAMPLING ** 2);
    }
  }
  return pixels;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

/** Encode des pixels RVB 8 bits en PNG (filtre « None » sur chaque ligne). */
function encodePng(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bits par composante
  header[9] = 2; // RVB
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    pixels.copy(rows, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const ICONS = [
  ['icon-192.png', 192, 0.44],
  ['icon-512.png', 512, 0.44],
  // Zone sûre « maskable » : cercle de 40 % de la taille ; marge en plus.
  ['icon-maskable-512.png', 512, 0.36],
];

mkdirSync(OUT_DIR, { recursive: true });
for (const [name, size, radiusRatio] of ICONS) {
  writeFileSync(new URL(name, OUT_DIR), encodePng(size, render(size, radiusRatio)));
  console.log(`public/icons/${name}`);
}
