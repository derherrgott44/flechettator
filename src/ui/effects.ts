/**
 * Effets communs aux réactions du téléphone et aux messages de volée de la télé. Ils ne font qu'habiller un écran
 * déjà à jour : rien ne les attend. Aucun ne se joue si l'appareil demande de
 * réduire les animations, ni sans `Element.animate` (très vieux navigateurs,
 * tests).
 */

/** Rebond d'une arrivée : dépasse sa taille avant de s'y poser. */
export const BOUNCE = 'cubic-bezier(0.3, 1.7, 0.5, 1)';

/** Vrai si les effets se jouent : à tester avant de préparer un écran pour eux. */
export function canAnimate(): boolean {
  return 'animate' in Element.prototype && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Joue `frames` sur `el` ; `null` si les effets ne se jouent pas. */
export function animate(el: Element, frames: Keyframe[], duration: number, options: KeyframeAnimationOptions = {}): Animation | null {
  return canAnimate() ? el.animate(frames, { duration, easing: 'ease-out', ...options }) : null;
}

/** Touche appuyée : elle s'enfonce et s'allume, puis rebondit. */
export function press(button: HTMLElement): void {
  animate(
    button,
    [
      { transform: 'scale(0.86)', filter: 'brightness(2)' },
      { transform: 'scale(1.08)', filter: 'brightness(1.5)', offset: 0.55 },
      { transform: 'none', filter: 'none' },
    ],
    320,
  );
}

/** Fait rebondir la touche (non désactivée) de `container` sous chaque toucher, avant qu'il soit traité. */
export function pressOnClick(container: HTMLElement): void {
  container.addEventListener(
    'click',
    (event) => {
      const el = (event.target as Element).closest<HTMLButtonElement>('button:not(:disabled)');
      if (el) press(el);
    },
    true,
  );
}

/** Secousse de gauche à droite, de `px` pixels au plus. */
export function shake(el: Element, px: number, duration: number, delay = 0): Animation | null {
  return animate(
    el,
    [0, -1, 1, -0.7, 0.5, 0].map((k) => ({ transform: `translateX(${k * px}px)` })),
    duration,
    { delay },
  );
}

/** Élément décoratif posé dans `parent` à la position (`x`, `y`) de la fenêtre, à retirer par l'appelant. */
export function decoration(parent: Element, x: number, y: number): HTMLElement {
  const el = document.createElement('span');
  el.className = 'effect';
  el.setAttribute('aria-hidden', 'true');
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  parent.append(el);
  return el;
}

/** Retire `el` à la fin de `animation`, ou aussitôt si rien ne se joue. */
export function removeAfter(el: Element, animation: Animation | null): void {
  if (animation) animation.onfinish = animation.oncancel = () => el.remove();
  else el.remove();
}

/**
 * `count` éclats aux couleurs `colors` partent du milieu de `from`, jusqu'à
 * `reach` px, en retombant de `fall` px. Ils sont ajoutés à `parent` ; renvoie
 * leurs animations.
 */
export function burst(
  parent: Element,
  from: Element,
  { count, colors, reach, size, duration, fall = 0 }: {
    count: number;
    colors: readonly string[];
    reach: number;
    size: number;
    duration: number;
    fall?: number;
  },
): Animation[] {
  if (!canAnimate()) return [];
  const box = from.getBoundingClientRect();
  const flights: Animation[] = [];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * 2 * Math.PI;
    const distance = reach * (0.4 + Math.random() * 0.6);
    const [x, y] = [Math.cos(angle) * distance, Math.sin(angle) * distance];
    const side = size * (0.6 + Math.random() * 0.8);
    const piece = decoration(parent, box.left + box.width / 2, box.top + box.height / 2);
    piece.style.width = `${side}px`;
    piece.style.height = `${i % 2 ? side : side / 2}px`;
    piece.style.background = colors[i % colors.length];
    const flight = animate(
        piece,
        [
          { transform: 'none', opacity: 1 },
          { transform: `translate(${x}px, ${y}px) rotate(${angle * 200}deg)`, opacity: 1, offset: 0.6 },
          { transform: `translate(${x * 1.15}px, ${y + fall}px) rotate(${angle * 380}deg)`, opacity: 0 },
        ],
        duration * (0.7 + Math.random() * 0.3),
      )!;
    removeAfter(piece, flight);
    flights.push(flight);
  }
  return flights;
}

/** `text`, de couleur `color`, vole du milieu de `from` à celui de `to` ; `landed` est appelé à l'arrivée. */
export function flyText(parent: Element, text: string, color: string, from: Element, to: Element, landed: () => void): void {
  if (!canAnimate()) return;
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const x = b.left + b.width / 2 - a.left - a.width / 2;
  const y = b.top + b.height / 2 - a.top - a.height / 2;
  const el = decoration(parent, a.left + a.width / 2, a.top + a.height / 2);
  el.classList.add('effect-text');
  el.style.color = color;
  el.textContent = text;
  const at = (dx: number, dy: number, scale: number): string =>
    `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${scale})`;
  const flight = animate(
    el,
    [{ transform: at(0, 0, 1.3) }, { transform: at(x * 0.4, y * 0.6 - 30, 1.5), offset: 0.5 }, { transform: at(x, y, 0.7) }],
    480,
    { easing: 'ease-in-out' },
  )!;
  flight.oncancel = () => el.remove();
  flight.onfinish = () => {
    el.remove();
    landed();
  };
}

/** Compteurs en marche : arrête chacun en affichant sa valeur finale. */
const counts = new Map<HTMLElement, () => void>();

/**
 * Fait défiler le nombre affiché par `el` de `from` à `to`, en `duration` ms
 * après `delay` ms ; `format` donne le texte d'une valeur. `el` montre déjà le
 * texte final : sans effets, il ne change pas.
 */
export function countTo(
  el: HTMLElement,
  from: number,
  to: number,
  duration: number,
  { delay = 0, format = String }: { delay?: number; format?: (value: number) => string } = {},
): void {
  counts.get(el)?.();
  if (from === to || !canAnimate()) return;
  const start = performance.now() + delay;
  let frame = 0;
  const finish = (): void => {
    cancelAnimationFrame(frame);
    counts.delete(el);
    el.textContent = format(to);
  };
  const step = (now: number): void => {
    const progress = Math.min(1, Math.max(0, (now - start) / duration));
    if (progress === 1 || !el.isConnected) return finish();
    el.textContent = format(Math.round(from + (to - from) * (1 - (1 - progress) ** 3)));
    frame = requestAnimationFrame(step);
  };
  counts.set(el, finish);
  el.textContent = format(from);
  frame = requestAnimationFrame(step);
}

/** Termine le compteur de `el`, s'il tourne encore. */
export function finishCount(el: HTMLElement): void {
  counts.get(el)?.();
}

/** Termine tous les compteurs en marche : à appeler avant de mettre l'écran à jour, sinon ils écriraient par-dessus. */
export function finishCounts(): void {
  for (const finish of [...counts.values()]) finish();
}
