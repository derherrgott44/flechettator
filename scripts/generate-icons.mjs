/**
 * Génère le logo de l'application (variante « B1 » : F dont la barre est une
 * fléchette plantée dans une vraie cible, cf. docs/logos/5-vraie-cible.html) :
 *
 * - `public/icons/logo.svg` : logo vectoriel, affiché sur l'écran d'accueil ;
 * - `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` :
 *   icônes de l'application installée, rastérisées avec Inkscape.
 *
 * Le disque du logo (rayon 204/512 ≈ 0,4) tient dans la zone de sécurité des
 * icônes Android adaptatives (cercle de 80 % du côté) : la même image sert
 * donc aussi d'icône « maskable » sans être rognée.
 *
 * Prérequis : Inkscape (`inkscape` dans le PATH), outil système utilisé
 * uniquement par ce script, pas par l'application.
 * Usage : `node scripts/generate-icons.mjs` (à relancer si le logo change).
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT_DIR = fileURLToPath(new URL('../public/icons/', import.meta.url));

/** Couleurs d'une cible de fléchettes classique. */
const BOARD = { dark: '#1a1a1a', light: '#efe2bf', red: '#d71920', green: '#12873f', ring: '#111', wire: '#9aa0a8' };

const r2 = (n) => Math.round(n * 100) / 100;

/** Point du cercle de centre (cx, cy) et de rayon r à l'angle `deg` (0° = droite). */
function pt(cx, cy, r, deg) {
  const a = (deg * Math.PI) / 180;
  return [r2(cx + r * Math.cos(a)), r2(cy + r * Math.sin(a))];
}

/** Secteur d'anneau entre les rayons r1 < r2 et les angles a1 < a2 (degrés). */
function sector(cx, cy, r1, rOut, a1, a2, fill) {
  const [x1, y1] = pt(cx, cy, rOut, a1);
  const [x2, y2] = pt(cx, cy, rOut, a2);
  const [x3, y3] = pt(cx, cy, r1, a2);
  const [x4, y4] = pt(cx, cy, r1, a1);
  return `<path d="M${x1} ${y1}A${r2(rOut)} ${r2(rOut)} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r2(r1)} ${r2(r1)} 0 0 0 ${x4} ${y4}Z" fill="${fill}"/>`;
}

/**
 * Cible de fléchettes à 20 secteurs (le 20 en haut, secteur sombre à anneaux
 * rouges), de rayon R au bord de l'anneau double, entourée de l'anneau noir
 * des numéros. Proportions épaissies pour rester lisibles en icône.
 */
function board(cx, cy, R) {
  const c = BOARD;
  const bull = 0.075 * R, obull = 0.16 * R, t1 = 0.55 * R, t2 = 0.64 * R, d1 = 0.9 * R;
  let s = `<circle cx="${cx}" cy="${cy}" r="${r2(R * 1.16)}" fill="${c.ring}"/>`;
  for (let i = 0; i < 20; i++) {
    const a1 = -90 + i * 18 - 9;
    const a2 = a1 + 18;
    const seg = i % 2 === 0 ? c.dark : c.light;
    const ring = i % 2 === 0 ? c.red : c.green;
    s += sector(cx, cy, obull, t1, a1, a2, seg);
    s += sector(cx, cy, t1, t2, a1, a2, ring);
    s += sector(cx, cy, t2, d1, a1, a2, seg);
    s += sector(cx, cy, d1, R, a1, a2, ring);
  }
  s += `<circle cx="${cx}" cy="${cy}" r="${r2(obull)}" fill="${c.green}"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${r2(bull)}" fill="${c.red}"/>`;
  for (const r of [R, d1, t2, t1, obull]) {
    s += `<circle cx="${cx}" cy="${cy}" r="${r2(r)}" fill="none" stroke="${c.wire}" stroke-width="${r2(R / 90)}"/>`;
  }
  return s;
}

/** Fléchette réaliste, pointe en (0, 0), orientée vers la droite, longueur 206. */
const DART = `
  <polygon points="0,0 -40,-4 -40,4" fill="url(#steel)" stroke="#1b1c20" stroke-width="2"/>
  <rect x="-108" y="-11" width="70" height="22" rx="6" fill="url(#metal)" stroke="#1b1c20" stroke-width="3"/>
  <g stroke="#4a4f57" stroke-width="3">
    <line x1="-96" y1="-9" x2="-96" y2="9"/><line x1="-86" y1="-9" x2="-86" y2="9"/>
    <line x1="-76" y1="-9" x2="-76" y2="9"/><line x1="-66" y1="-9" x2="-66" y2="9"/>
    <line x1="-56" y1="-9" x2="-56" y2="9"/>
  </g>
  <rect x="-152" y="-5" width="48" height="10" rx="3" fill="#f2f2f2" stroke="#1b1c20" stroke-width="2"/>
  <polygon points="-144,-4 -200,-40 -206,-4" fill="#e0102a" stroke="#1b1c20" stroke-width="2"/>
  <polygon points="-144,4 -200,40 -206,4" fill="#b00c21" stroke="#1b1c20" stroke-width="2"/>
  <rect x="-206" y="-4" width="62" height="8" fill="#ff4a5e"/>`;

/** Logo B1 complet, 512 × 512, fond sombre de l'application. */
function logoSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
<defs>
  <linearGradient id="metal" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#f4f5f7"/><stop offset=".45" stop-color="#b9bec6"/><stop offset="1" stop-color="#6f757e"/>
  </linearGradient>
  <linearGradient id="steel" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#9aa0a8"/>
  </linearGradient>
</defs>
<rect width="512" height="512" fill="#2b2d33"/>
<circle cx="256" cy="256" r="200" fill="#1b1c20"/>
<circle cx="256" cy="256" r="196" fill="none" stroke="#e0102a" stroke-width="16"/>
${board(322, 256, 92)}
<g stroke="#1b1c20" stroke-width="12" stroke-linejoin="round">
  <rect x="132" y="130" width="50" height="252" rx="8" fill="#f2f2f2"/>
  <rect x="132" y="130" width="150" height="48" rx="8" fill="#f2f2f2"/>
</g>
<rect x="132" y="130" width="50" height="252" rx="8" fill="#f2f2f2"/>
<rect x="132" y="130" width="150" height="48" rx="8" fill="#f2f2f2"/>
<g transform="translate(322 256) scale(0.95)">${DART}</g>
</svg>
`;
}

/** Icônes PNG exportées depuis le logo : nom de fichier, côté en pixels. */
const PNG_ICONS = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['icon-maskable-512.png', 512],
];

mkdirSync(OUT_DIR, { recursive: true });
const svgPath = `${OUT_DIR}logo.svg`;
writeFileSync(svgPath, logoSvg());
console.log(`logo.svg écrit dans ${OUT_DIR}`);
for (const [name, size] of PNG_ICONS) {
  execFileSync('inkscape', [svgPath, '--export-type=png', `--export-filename=${OUT_DIR}${name}`, `-w`, String(size), `-h`, String(size)], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  console.log(`${name} (${size} px) écrit`);
}
