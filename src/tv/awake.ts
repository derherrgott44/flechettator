import { keepScreenOn } from '../platform';
import awakeVideo from './awake.mp4?no-inline';

/**
 * Empêche la mise en veille de la télé tant que la page est ouverte : verrou
 * d'écran du navigateur et, en secours, vidéo muette en boucle derrière la
 * page, relancée à chaque retour au premier plan. À appeler une seule fois ;
 * un refus du navigateur est ignoré.
 */
export function keepTvAwake(root: HTMLElement): void {
  void keepScreenOn();

  const video = document.createElement('video');
  video.className = 'tv-awake';
  video.muted = true;
  video.loop = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.src = awakeVideo;
  root.append(video);

  const play = (): void => {
    if (document.visibilityState === 'visible') video.play().catch(() => {});
  };
  document.addEventListener('visibilitychange', play);
  play();
}
