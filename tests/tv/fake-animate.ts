import { vi } from 'vitest';

/** Animation lancée par `Element.animate`, avec de quoi savoir comment elle s'est terminée. */
export interface FakeAnimation {
  target: Element;
  keyframes: Keyframe[];
  duration: number;
  delay: number;
  state: 'running' | 'finished' | 'canceled';
}

/**
 * Remplace `Element.animate`, absent de jsdom, par des animations qui ne
 * changent rien à l'écran et se terminent après leur délai et leur durée (à
 * utiliser avec les fausses minuteries). Renvoie la liste, complétée à chaque
 * lancement. Annulé par {@link removeFakeAnimate}.
 */
export function fakeAnimate(): FakeAnimation[] {
  const started: FakeAnimation[] = [];
  Element.prototype.animate = function (this: Element, keyframes, options) {
    const { duration, delay = 0 } = options as KeyframeAnimationOptions;
    const record: FakeAnimation = {
      target: this,
      keyframes: keyframes as Keyframe[],
      duration: duration as number,
      delay,
      state: 'running',
    };
    started.push(record);
    const animation = { onfinish: null as (() => void) | null, cancel: vi.fn() };
    const timer = setTimeout(() => {
      record.state = 'finished';
      animation.onfinish?.();
    }, record.duration + delay);
    animation.cancel.mockImplementation(() => {
      clearTimeout(timer);
      if (record.state === 'running') record.state = 'canceled';
    });
    return animation as unknown as Animation;
  };
  return started;
}

export function removeFakeAnimate(): void {
  delete (Element.prototype as Partial<Element>).animate;
}
