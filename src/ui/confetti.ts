import { isNoelOn } from '../noel';

/** Couleurs des confettis : rouge des marques, blanc, puis quelques couleurs vives. */
const COLORS = ['#e0102a', '#f2f2f2', '#ffd23f', '#3bceac', '#4d9de0'];
/** Avec le thème de Noël : rouge, vert, or, blanc et bleu de glace. */
const NOEL_COLORS = ['#e0102a', '#35a866', '#ffd23f', '#f2f2f2', '#a9d8ff'];
/** Nombre de confettis tirés par chaque canon. */
const PER_CANNON = 80;
/** Durée totale de l'animation (ms), fondu final compris. */
const DURATION_MS = 3500;
/** Durée du fondu de fin (ms). */
const FADE_MS = 600;
/** Accélération verticale (px/ms²) et freinage par l'air (par ms). */
const GRAVITY = 0.0009;
const DRAG = 0.0015;

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  /** Phase et vitesse du « flottement » : la largeur oscille comme un papier qui tourne. */
  wobble: number;
  wobbleSpeed: number;
  w: number;
  h: number;
  color: string;
}

/**
 * Lance des confettis, tirés vers le haut depuis les deux coins bas de
 * `container`, qui retombent en tournoyant puis disparaissent en fondu.
 *
 * Le dessin se fait dans un `<canvas id="confetti">` ajouté à `container`
 * (qui doit couvrir l'écran), sans capter les touchers. Le canvas est retiré
 * à la fin ; si `container` quitte le document avant (« Corriger »,
 * « Rejouer »…), l'animation s'arrête d'elle-même.
 *
 * Ne fait rien si l'utilisateur a demandé à réduire les animations
 * (`prefers-reduced-motion`) ou si le navigateur ne sait pas dessiner.
 */
export function launchConfetti(container: HTMLElement): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'confetti';
  canvas.className = 'confetti';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  container.append(canvas);

  const width = window.innerWidth;
  const height = window.innerHeight;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.scale(ratio, ratio);

  const colors = isNoelOn() ? NOEL_COLORS : COLORS;
  const pieces: Piece[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < PER_CANNON; i++) {
      // Tir vers le haut et vers le centre, entre 55° et 85° au-dessus de l'horizontale.
      const angle = ((55 + Math.random() * 30) * Math.PI) / 180;
      const speed = (1 + Math.random() * 0.8) * Math.sqrt(height / 700);
      pieces.push({
        x: side < 0 ? 0 : width,
        y: height,
        vx: -side * Math.cos(angle) * speed,
        vy: -Math.sin(angle) * speed,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.02,
        wobble: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.005 + Math.random() * 0.01,
        w: 6 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  const start = performance.now();
  let last = start;
  const frame = (now: number): void => {
    const elapsed = now - start;
    if (!canvas.isConnected || elapsed >= DURATION_MS) {
      canvas.remove();
      return;
    }
    // Pas de temps borné : un onglet masqué ne doit pas téléporter les confettis.
    const dt = Math.min(now - last, 50);
    last = now;

    ctx.clearRect(0, 0, width, height);
    ctx.globalAlpha = Math.min(1, (DURATION_MS - elapsed) / FADE_MS);
    for (const p of pieces) {
      p.vx -= p.vx * DRAG * dt;
      p.vy += GRAVITY * dt - p.vy * DRAG * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      p.wobble += p.wobbleSpeed * dt;
      if (p.y > height + 20) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = p.color;
      const w = p.w * Math.cos(p.wobble);
      ctx.fillRect(-w / 2, -p.h / 2, w, p.h);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
