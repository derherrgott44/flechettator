import { point, svgElement } from './board';
import { animate } from './effects';

/** Durée de la course des aiguilles, puis de la cloche (ms). */
const RUN_MS = 1900;
const BELL_MS = 1100;
/** Durée totale de « Midi pile », confettis compris (ms). */
export const NOON_MS = 3700;

/** Aiguille pointée vers le haut, de longueur `length`. */
function hand(length: number, width: number, color: string): SVGPathElement {
  const [w, l] = [width, length];
  return svgElement('path', {
    d: `M${-w} ${l * 0.14}L${-w * 0.7} ${-l * 0.88}L0 ${-l}L${w * 0.7} ${-l * 0.88}L${w} ${l * 0.14}Z`,
    fill: color,
    stroke: '#15161a',
    'stroke-width': 2,
  });
}

/**
 * Fin du Tour de l'horloge, « Midi pile » : la cible `svg`, centrée sur 0 et de
 * rayon `radius`, devient une horloge. Ses aiguilles s'emballent, s'arrêtent sur
 * le 20, tout en haut, puis elle se balance comme une cloche dans des ondes et
 * `confetti` confettis. Sans animations, les aiguilles sont posées sur midi.
 *
 * `strike` : moment du premier coup (ms), pour y accorder le reste de l'écran ;
 * 0 sans animations. `stop` arrête tout et retire ce qui a été ajouté.
 */
export function strikeNoon(
  svg: SVGSVGElement,
  radius: number,
  color: string,
  confetti: number,
): { strike: number; stop: () => void } {
  const hours = hand(radius * 0.58, radius * 0.045, color);
  const minutes = hand(radius * 0.96, radius * 0.032, '#f4f4f4');
  const hub = svgElement('circle', { r: radius * 0.065, fill: '#f4f4f4', stroke: '#15161a', 'stroke-width': 3 });
  const added: Element[] = [hours, minutes, hub];
  svg.append(...added);
  const running: (Animation | null)[] = [];
  const play = (el: Element, frames: Keyframe[], duration: number, options?: KeyframeAnimationOptions): void => {
    running.push(animate(el, frames, duration, options));
  };
  const slowDown = { easing: 'cubic-bezier(0.3, 0.1, 0.25, 1)' };
  play(hours, [{ transform: 'rotate(-120deg)' }, { transform: 'none' }], RUN_MS, slowDown);
  play(minutes, [{ transform: 'rotate(-1440deg)' }, { transform: 'rotate(0deg)' }], RUN_MS, slowDown);
  const strike = running[0] ? RUN_MS : 0;
  if (strike) {
    play(svg, [0, 7, -7, 6, -6, 4, -4, 2, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), BELL_MS, {
      delay: strike,
      easing: 'ease-in-out',
    });
    for (let i = 0; i < 3; i++) {
      const wave = svgElement('circle', { r: radius * 1.6, fill: 'none', stroke: color, 'stroke-width': 8, opacity: 0 });
      added.push(wave);
      svg.append(wave);
      play(wave, [{ transform: 'scale(0.1)', opacity: 0.9 }, { transform: 'scale(1)', opacity: 0 }], 800, { delay: strike + i * 170 });
    }
    for (let i = 0; i < confetti; i++) {
      const [x, y] = point(radius * (0.6 + Math.random() * 1.2), Math.random() * 360);
      const size = radius * (0.04 + Math.random() * 0.04);
      const piece = svgElement('rect', { width: size, height: size * 0.6, fill: [color, '#fff', '#ffd23f'][i % 3], opacity: 0 });
      added.push(piece);
      svg.append(piece);
      play(
        piece,
        [
          { transform: 'scale(0.3)', opacity: 1 },
          { transform: `translate(${x}px, ${y}px) rotate(${x * 3}deg)`, opacity: 1, offset: 0.45, easing: 'ease-in' },
          { transform: `translate(${x}px, ${y + radius}px) rotate(${x * 6}deg)`, opacity: 0 },
        ],
        1200 + Math.random() * 500,
        { delay: strike },
      );
    }
  }
  return {
    strike,
    stop() {
      for (const animation of running) animation?.cancel();
      for (const el of added) el.remove();
    },
  };
}
