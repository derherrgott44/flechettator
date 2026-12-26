import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { releaseScreen } from '../../src/platform';
import { keepTvAwake } from '../../src/tv/awake';

const play = vi.fn(() => Promise.resolve());

beforeEach(() => {
  document.body.innerHTML = '<main></main>';
  play.mockClear();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play);
});

afterEach(() => {
  releaseScreen();
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, 'wakeLock');
});

describe('anti-veille de la télé', () => {
  it('demande le verrou d’écran et lance une vidéo muette en boucle', () => {
    const request = vi.fn(() => Promise.resolve({ release: () => Promise.resolve() }));
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
    keepTvAwake(document.querySelector('main')!);
    expect(request).toHaveBeenCalledWith('screen');
    const video = document.querySelector('video')!;
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(video.getAttribute('src')).toContain('awake');
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('relance la vidéo au retour de la page au premier plan', () => {
    keepTvAwake(document.querySelector('main')!);
    play.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(play).toHaveBeenCalled();
  });

  it('ignore le refus de lecture du navigateur', async () => {
    play.mockReturnValueOnce(Promise.reject(new Error('refus')));
    keepTvAwake(document.querySelector('main')!);
    await Promise.resolve();
    expect(document.querySelector('video')).not.toBeNull();
  });
});
