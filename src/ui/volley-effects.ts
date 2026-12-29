import { fr } from '../i18n/fr';
import { MAX_VOLLEY } from '../x01/engine';
import { svgElement } from './board';
import { BOUNCE, animate, burst, canAnimate, countTo, decoration, finishCount, removeAfter, shake } from './effects';

/**
 * Message de fin de volée du 301 / 501, commun au téléphone et à la télé :
 * genre de la volée, durée et effets (versions choisies par le PO sur maquette,
 * 29/12/2026). Seuls `transform` et `opacity` sont animés, pour le Fire Stick.
 */

/** Durée d'affichage du message de fin de volée (ms). */
export const VOLLEY_MESSAGE_MS = 2000;
/** Durée du message animé d'un 180 et d'une volée à zéro (ms), le temps de voir la scène. */
export const MAX_VOLLEY_MESSAGE_MS = 3000;
export const ZERO_MESSAGE_MS = 2600;
/** Points à partir desquels une volée est félicitée, puis félicitée plus fort. */
const PRAISE_FROM = 100;
const HIGH_PRAISE_FROM = 140;

/** 180 : instant de chaque coup (ms) et ce qu'il affiche. */
const MAX_VOLLEY_HITS = [
  { at: 0, text: '60' },
  { at: 380, text: '120' },
  { at: 800, text: fr.maxVolley },
] as const;
const GOLD = ['#ffd23f', '#fff3b0', '#ffb52e'];
const STRAW = ['#b98a4a', '#8f6630', '#d8ad6a'];

/** Volée terminée. `opened` : le joueur a ouvert (toujours vrai sans entrée double) ; `remaining` : après la volée. */
export interface FinishedVolley {
  points: number;
  bust: boolean;
  opened: boolean;
  remaining: number;
}

/** Félicitations d'une volée de 100 points ou plus, `null` en dessous. */
export function praiseFor({ points, bust }: FinishedVolley): string | null {
  if (bust || points < PRAISE_FROM) return null;
  if (points === MAX_VOLLEY) return fr.praiseMax;
  return points >= HIGH_PRAISE_FROM ? fr.praiseHigh : fr.praise;
}

/**
 * Vrai pour une volée qui n'a rien rapporté. Pas avant l'ouverture en entrée
 * double : ces volées-là y sont normales, la plaisanterie lasserait.
 */
function isZero({ points, bust, opened }: FinishedVolley): boolean {
  return points === 0 && !bust && opened;
}

/** Durée du message de `volley` (ms). */
export function volleyMessageMs(volley: FinishedVolley): number {
  if (!canAnimate()) return VOLLEY_MESSAGE_MS;
  if (!volley.bust && volley.points === MAX_VOLLEY) return MAX_VOLLEY_MESSAGE_MS;
  return isZero(volley) ? ZERO_MESSAGE_MS : VOLLEY_MESSAGE_MS;
}

/** Éléments du message, qui occupe toute la fenêtre. */
export interface VolleyMessageParts {
  overlay: HTMLElement;
  score: HTMLElement;
  remaining: HTMLElement;
  /** Félicitations, `null` si la volée n'en a pas. */
  praise: HTMLElement | null;
}

/** Ce qui change d'un écran à l'autre. */
export interface VolleyScreen {
  /** Agrandissement des éclats, des secousses et de la boule de foin. */
  scale: number;
  /** Point du score, en part de sa largeur, par lequel « Bust ! » reste accroché. */
  pivot: string;
  /** Descente de « reste » sous le mot qui pend (px). */
  drop: number;
  /** Vibration d'un coup, le cas échéant. */
  buzz?: (ms?: number) => void;
}

/**
 * Joue les effets du message de `volley`, à la couleur `color` du joueur :
 * - les points s'abattent comme un tampon, puis « reste » descend ;
 * - à partir de 100, les félicitations surgissent avec des éclats dorés ;
 * - un 180 tombe en trois coups (60, 120, 180) et explose ;
 * - « Bust ! » se décroche et pend de travers ;
 * - une volée à zéro : du vent, et une boule de foin traverse l'écran.
 *
 * Renvoie de quoi tout arrêter, à appeler à la fermeture du message.
 */
export function showVolley(parts: VolleyMessageParts, volley: FinishedVolley, color: string, screen: VolleyScreen): () => void {
  if (!canAnimate()) return () => {};
  parts.overlay.classList.add('animated');
  const scene = new Scene();
  if (volley.bust) hang(scene, parts, screen);
  else if (isZero(volley)) blowTumbleweed(scene, parts, screen);
  else if (volley.points === MAX_VOLLEY) explode(scene, parts, volley, color, screen);
  else stamp(scene, parts, volley, color, screen);
  return () => {
    scene.stop();
    finishCount(parts.remaining);
  };
}

/** Animations et attentes d'un message, à arrêter ensemble. */
class Scene {
  private readonly played: Animation[] = [];
  private readonly timers: ReturnType<typeof setTimeout>[] = [];

  /** Retient des animations déjà lancées ; renvoie la première. */
  play(...animations: (Animation | null)[]): Animation {
    this.played.push(...animations.filter((animation) => animation !== null));
    return animations[0]!;
  }

  at(ms: number, run: () => void): void {
    this.timers.push(setTimeout(run, ms));
  }

  stop(): void {
    this.timers.forEach(clearTimeout);
    // Sans suite : ni éclats, ni retrait d'un décor, qui part avec le message.
    for (const animation of this.played) {
      animation.onfinish = animation.oncancel = null;
      animation.cancel();
    }
  }
}

/** « reste » descend jusqu'au score d'après la volée, dans `delay` ms. */
function countDown(remaining: HTMLElement, volley: FinishedVolley, delay: number): void {
  countTo(remaining, volley.remaining + volley.points, volley.remaining, 600, { delay, format: fr.remainingAfter });
}

function popPraise(scene: Scene, praise: HTMLElement | null, delay: number): void {
  if (!praise) return;
  scene.play(
    animate(praise, [{ transform: 'scale(0)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380, {
      delay,
      fill: 'backwards',
      easing: BOUNCE,
    }),
  );
}

function stamp(scene: Scene, { overlay, score, remaining, praise }: VolleyMessageParts, volley: FinishedVolley, color: string, { scale }: VolleyScreen): void {
  scene.play(
    animate(score, [{ transform: 'scale(3)', opacity: 0 }, { transform: 'scale(0.92)', opacity: 1, offset: 0.7 }, { transform: 'none' }], 280, {
      easing: 'ease-in',
    }),
    shake(overlay, 5 * scale, 220, 200),
  );
  countDown(remaining, volley, 300);
  if (!praise) return;
  popPraise(scene, praise, 260);
  const high = volley.points >= HIGH_PRAISE_FROM;
  scene.at(280, () => {
    scene.play(...burst(overlay, score, {
      count: high ? 32 : 18,
      colors: [...GOLD, color],
      reach: (high ? 260 : 200) * scale,
      size: 11 * scale,
      duration: 850,
      fall: 100 * scale,
    }));
  });
}

function explode(scene: Scene, { overlay, score, remaining, praise }: VolleyMessageParts, volley: FinishedVolley, color: string, { scale, buzz }: VolleyScreen): void {
  for (const { at, text } of MAX_VOLLEY_HITS) {
    const last = text === fr.maxVolley;
    const hit = (): void => {
      score.textContent = text;
      scene.play(
        animate(score, [{ transform: `scale(${last ? 2.6 : 1.7})` }, { transform: 'none' }], 240, { easing: 'ease-in' }),
        shake(overlay, (last ? 13 : 4) * scale, last ? 420 : 180),
      );
      if (at > 0) buzz?.(last ? 120 : undefined);
      if (last) {
        scene.play(
          ...burst(overlay, score, { count: 46, colors: [...GOLD, color], reach: 300 * scale, size: 13 * scale, duration: 900, fall: 140 * scale }),
        );
      }
    };
    if (at === 0) hit();
    else scene.at(at, hit);
  }
  popPraise(scene, praise, 1050);
  countDown(remaining, volley, 1300);
}

function hang(scene: Scene, { score, remaining }: VolleyMessageParts, { pivot, drop }: VolleyScreen): void {
  score.style.transformOrigin = `${pivot} 20%`;
  scene.play(animate(
    score,
    [
      { transform: 'scale(1.5)', opacity: 0 },
      { transform: 'none', opacity: 1, offset: 0.18 },
      { transform: 'none', offset: 0.3 },
      { transform: 'rotate(24deg)', offset: 0.5 },
      { transform: 'rotate(9deg)', offset: 0.68 },
      { transform: 'rotate(18deg)', offset: 0.84 },
      { transform: 'rotate(14deg)' },
    ],
    1300,
    { fill: 'forwards' },
  ));
  // « reste » s'écarte sous le mot qui pend.
  const down = `translateY(${drop}px)`;
  scene.play(animate(
    remaining,
    [{ transform: 'none' }, { transform: 'none', offset: 0.3 }, { transform: down, offset: 0.5 }, { transform: down }],
    1300,
    { fill: 'forwards' },
  ));
}

/** Boule de foin : des brins en boucles, dans un carré de 100. */
function tumbleweed(): SVGSVGElement {
  const svg = svgElement('svg', { viewBox: '0 0 100 100', fill: 'none', 'stroke-width': 3 });
  for (let i = 0; i < 13; i++) {
    svg.append(
      svgElement('ellipse', {
        cx: 50 + ((i % 3) - 1) * 5,
        cy: 50 + ((i % 4) - 1.5) * 4,
        rx: 40 - (i % 4) * 6,
        ry: 20 + (i % 5) * 5,
        transform: `rotate(${i * 29} 50 50)`,
        stroke: STRAW[i % STRAW.length],
      }),
    );
  }
  return svg;
}

function blowTumbleweed(scene: Scene, { overlay, score }: VolleyMessageParts, { scale }: VolleyScreen): void {
  const width = window.innerWidth;
  const height = window.innerHeight;
  scene.play(animate(score, [{ transform: 'scale(0.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], 300));
  // Le zéro, tout seul, penche un peu sous le vent.
  scene.play(animate(score, [{ transform: 'none' }, { transform: 'rotate(4deg)', offset: 0.4 }, { transform: 'rotate(5deg)', offset: 0.6 }, { transform: 'none' }], 1700, {
    delay: 400,
    easing: 'ease-in-out',
  }));
  for (let i = 0; i < 9; i++) {
    const length = (50 + ((i * 13) % 60)) * scale;
    const gust = decoration(overlay, -length, height * (0.22 + i * 0.07));
    gust.style.cssText += `width:${length}px;height:${3 * scale}px;border-radius:9px;background:#ffffff40`;
    removeAfter(
      gust,
      scene.play(animate(gust, [{ transform: 'none' }, { transform: `translateX(${width + 2 * length}px)` }], 700 + ((i * 90) % 400), {
        delay: 250 + i * 170,
        easing: 'linear',
      })),
    );
  }
  const size = 110 * scale;
  const roll = decoration(overlay, -size, height - size * 1.5);
  roll.style.width = roll.style.height = `${size}px`;
  const ball = tumbleweed();
  roll.append(ball);
  removeAfter(
    roll,
    scene.play(animate(roll, [{ transform: 'none' }, { transform: `translateX(${width + 2 * size}px)` }], 2000, { delay: 350, easing: 'linear' })),
  );
  scene.play(animate(
    ball,
    // Rebonds de moins en moins hauts, un tour de roue continu.
    [0, 0.64, 0, 0.42, 0, 0.25, 0].map((bounce, i) => ({
      transform: `translateY(${-bounce * size}px) rotate(${i * 150}deg)`,
      easing: i % 2 ? 'ease-in' : 'ease-out',
    })),
    2000,
    { delay: 350, easing: 'linear' },
  ));
}
