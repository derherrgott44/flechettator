import scenesUrl from 'virtual:killer-scenes-url';
import type { KillerEvent } from '../killer/types';
import { svgElement } from '../ui/board';
import { element } from './dom';
import { boxIn, type Point } from './effects';
import { HEART } from './killer';
import type { Area, SceneStage } from './killer-scenes/stage';

/** Moment du Killer qui a ses animations. */
export type KillerMoment = 'draw' | 'killer' | 'attack' | 'self' | 'out' | 'duel';

/** Une animation demandée ; `lost` : vies perdues, `lives` : vies de la cible avant. */
export interface Cue {
  moment: KillerMoment;
  player: number;
  target: number;
  lost: number;
  lives: number;
}

/** Une animation : son moment, sa durée, et si elle occupe tout l'écran (la neige disparaît). */
export interface SceneInfo {
  moment: KillerMoment;
  ms: number;
  fullscreen: boolean;
  play(stage: SceneStage, cue: Cue): void;
}

/** Animations, par nom. */
export type Scenes = Record<string, SceneInfo>;

/** Écart entre deux cœurs qui se brisent, puis chute des moitiés de l'un d'eux (ms) ; moins près de la fin d'une scène. */
const HEART_STEP_MS = 180;
const HEART_FALL_MS = 850;
/** Chute que l'écart entre deux cœurs, resserré, laisse au dernier si la scène en a le temps (ms). */
const MIN_FALL_MS = 300;
/** Marge entre la fin d'une chute et celle de la scène (ms). */
const FALL_MARGIN_MS = 20;
/** Cassure d'un cœur : chaque moitié, à gauche puis à droite. */
const HEART_HALVES = [
  '0 0,50% 0,38% 35%,60% 60%,45% 100%,0 100%',
  '50% 0,100% 0,100% 100%,45% 100%,60% 60%,38% 35%',
];

/** Pas de temps maximal d'un dessin (s) : une image en retard ne doit pas téléporter les particules. */
const MAX_STEP_S = 0.05;
/** Finesse des dessins qui n'en demandent pas une autre : assez pour des lueurs, et léger pour le Fire Stick. */
const PAINT_DENSITY = 0.5;
/** Tout l'écran. */
const SCREEN: Area = { left: 0, top: 0, width: 960, height: 540 };

/** Dernière animation jouée à chaque moment, tant que la page est ouverte. */
const lastPlayed = new Map<KillerMoment, string>();

/**
 * Suite d'animations d'une saisie : attaque ou « soi-même », puis élimination,
 * puis duel des deux survivants. `livesBefore` : vies de la cible avant la
 * saisie ; `alive` : joueurs en vie après elle, dans l'ordre de jeu.
 */
export function cuesFor(event: KillerEvent, livesBefore: number, alive: readonly number[]): Cue[] {
  const { player } = event;
  if (event.kind === 'killer') return [{ moment: 'killer', player, target: player, lost: 0, lives: livesBefore }];
  const { target, lost } = event;
  const hit: Cue = { moment: target === player ? 'self' : 'attack', player, target, lost, lives: livesBefore };
  const cues = [hit];
  if (event.out) cues.push({ ...hit, moment: 'out' });
  if (event.duel) cues.push({ moment: 'duel', player: alive[0], target: alive[1], lost: 0, lives: 0 });
  return cues;
}

/** Une animation du moment, au hasard, différente de la dernière jouée pour ce moment s'il y a le choix. */
export function pickScene(
  scenes: Scenes,
  moment: KillerMoment,
  last: ReadonlyMap<KillerMoment, string>,
  random: () => number = Math.random,
): string | null {
  const names = Object.keys(scenes).filter((name) => scenes[name].moment === moment);
  const choices = names.length > 1 ? names.filter((name) => name !== last.get(moment)) : names;
  return choices[Math.floor(random() * choices.length)] ?? null;
}

let loading: Promise<Scenes | null> | null = null;
let failedLoads = 0;
let missing = false;

/**
 * Charge les animations une seule fois ; après un échec (`null`), le prochain
 * appel réessaie. Chrome garde l'échec d'un `import()` jusqu'au rechargement de
 * la page : l'adresse change alors, pour interroger vraiment le réseau. Le code
 * partagé avec la page n'est pas chargé une seconde fois : le fichier le
 * demande toujours à la même adresse.
 */
export function loadScenes(): Promise<Scenes | null> {
  if (loading) return loading;
  const url = failedLoads > 0 ? `${scenesUrl}?${failedLoads}` : scenesUrl;
  const file: Promise<typeof import('./killer-scenes/index')> =
    failedLoads > 0 ? import(/* @vite-ignore */ url) : import('./killer-scenes/index');
  loading = file.then(
    ({ scenes }) => {
      missing = false;
      return scenes;
    },
    () => {
      missing = isMissing(url);
      failedLoads++;
      loading = null;
      return null;
    },
  );
  return loading;
}

/**
 * Vrai si, au dernier chargement, le serveur a répondu que le fichier n'existe
 * pas : une nouvelle version a été mise en ligne depuis l'ouverture de la page.
 */
export function scenesMissing(): boolean {
  return missing;
}

/** Réponse 404 à la demande de `url` ; faux si le réseau est coupé ou si le navigateur ne le dit pas. */
function isMissing(url: string): boolean {
  const entry = performance.getEntriesByName?.(new URL(url, location.href).href, 'resource').at(-1);
  return (entry as PerformanceResourceTiming | undefined)?.responseStatus === 404;
}

/**
 * Ouvre une scène dans `view`, au-dessus des cartes de `body`, encore immobiles :
 * leurs positions sont mesurées ici, une fois pour toutes. `ms` : durée de la
 * scène, avant la fin de laquelle les cœurs brisés sont tombés. `onError` reçoit
 * l'erreur d'une minuterie ou d'un dessin ; à l'appelant d'arrêter la scène. Une
 * erreur de mesure est levée, sans rien laisser dans `view`.
 */
export function createStage(
  view: HTMLElement,
  body: HTMLElement,
  ms: number,
  onError: (error: unknown) => void,
): SceneStage {
  const opened = performance.now();
  const layer = element('div', 'tv-scene');
  const frame = element('div', 'tv-effects', layer);
  frame.setAttribute('aria-hidden', 'true');
  view.append(frame);

  const cards = [...body.querySelectorAll<HTMLElement>('.tv-card')];
  /** Centre de chaque carte, puis ses cœurs et leur place. */
  const measure = () => ({
    centers: cards.map((card): Point => {
      const { centerX, centerY } = boxIn(layer, card);
      return [centerX, centerY];
    }),
    hearts: cards.map((card) =>
      [...card.querySelectorAll('.tv-heart')].map((el) => ({ el, box: boxIn(layer, el) })),
    ),
  });
  let measures: ReturnType<typeof measure>;
  try {
    measures = measure();
  } catch (error) {
    frame.remove();
    throw error;
  }
  const { centers, hearts } = measures;
  const styles = cards
    .flatMap((card) => [card, ...card.querySelectorAll('*')])
    .map((el) => [el, el.getAttribute('style')] as const);

  const timers = new Set<ReturnType<typeof setTimeout>>();
  const animations: Animation[] = [];
  /** Dessins en cours, et leur prochaine image. */
  const drawings = new Map<HTMLCanvasElement, number>();
  const broken: Element[] = [];

  /** Temps qui reste avant la fin de la scène, marge déduite (ms). */
  const timeLeft = (): number => Math.max(0, ms - FALL_MARGIN_MS - (performance.now() - opened));

  /** Deux moitiés du cœur, qui s'écartent et tombent en `fallMs` ms. */
  const dropHalves = ({ left, top, width, height }: ReturnType<typeof boxIn>, fallMs: number): void => {
    HEART_HALVES.forEach((shape, i) => {
      const side = i === 0 ? -1 : 1;
      const svg = svgElement('svg', { viewBox: HEART.box, width, height });
      svg.append(svgElement('path', { d: HEART.path, fill: '#ff4d5e', stroke: '#fff', 'stroke-width': 1 }));
      const half = element('div', '', svg);
      half.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;clip-path:polygon(${shape})`;
      layer.append(half);
      const pose = (scale: number, x: number, y: number, tilt: number): string =>
        `scale(${scale}) translate(${side * x}px, ${y}px) rotate(${side * tilt}deg)`;
      const fall = stage.animate(
        half,
        [
          { transform: 'none', opacity: 1 },
          { transform: pose(2.1, 4, -8, 8), opacity: 1, offset: 0.3 },
          { transform: pose(1.5, 34, 60, 70), opacity: 0 },
        ],
        fallMs,
      );
      fall.onfinish = () => half.remove();
    });
  };

  const stage: SceneStage = {
    layer,
    cards,
    who(player) {
      const card = cards[player];
      return {
        name: card.querySelector('.tv-name')!.textContent!,
        number: Number(card.querySelector('.tv-card-number')!.textContent),
        color: card.style.getPropertyValue('--color'),
      };
    },
    mid: (player) => centers[player],
    heartAt(player, heart) {
      const { centerX, centerY } = hearts[player][heart].box;
      return [centerX, centerY];
    },
    at(ms, run) {
      const timer = setTimeout(() => {
        timers.delete(timer);
        try {
          run();
        } catch (error) {
          onError(error);
        }
      }, ms);
      timers.add(timer);
    },
    animate(el, frames, ms, options) {
      const animation = el.animate(frames, { duration: ms, fill: 'both', easing: 'ease-out', ...options });
      animations.push(animation);
      return animation;
    },
    paint(seconds, draw, density = PAINT_DENSITY, parent = layer, area = SCREEN) {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { left, top, width, height } = area;
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      canvas.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:${width}px;height:${height}px`;
      parent.append(canvas);
      let start: number | undefined;
      let previous = 0;
      const step = (now: number): void => {
        start ??= previous = now;
        const t = (now - start) / 1000;
        if (t >= seconds) {
          drawings.delete(canvas);
          canvas.remove();
          return;
        }
        drawings.set(canvas, requestAnimationFrame(step));
        const dt = Math.min(MAX_STEP_S, (now - previous) / 1000);
        previous = now;
        // État par défaut à chaque image : rien ne reste de la précédente.
        ctx.save();
        ctx.setTransform(density, 0, 0, density, -left * density, -top * density);
        ctx.clearRect(left, top, width, height);
        try {
          draw(ctx, t, dt);
        } catch (error) {
          onError(error);
        }
        ctx.restore();
      };
      drawings.set(canvas, requestAnimationFrame(step));
    },
    loseHearts(player, from, count, startMs, onBreak) {
      const spread = Math.max(0, timeLeft() - startMs - MIN_FALL_MS);
      const step = Math.min(HEART_STEP_MS, spread / Math.max(1, count - 1));
      for (let i = 0; i < count; i++) {
        const heart = from - 1 - i;
        stage.at(startMs + i * step, () => {
          const { el, box } = hearts[player][heart];
          el.classList.add('lost');
          broken.push(el);
          const fallMs = Math.min(HEART_FALL_MS, timeLeft());
          if (onBreak) onBreak(stage.heartAt(player, heart), fallMs);
          else dropHalves(box, fallMs);
        });
      }
    },
    stop() {
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      for (const request of drawings.values()) cancelAnimationFrame(request);
      drawings.clear();
      for (const animation of animations.splice(0)) animation.cancel();
      for (const el of broken.splice(0)) el.classList.remove('lost');
      for (const [el, style] of styles) {
        if (el.getAttribute('style') === style) continue;
        if (style === null) el.removeAttribute('style');
        else el.setAttribute('style', style);
      }
      layer.replaceChildren();
      frame.remove();
    },
  };
  return stage;
}

/**
 * Joue `cues` à la suite sur les cartes de `body`, déjà en place dans `view` ;
 * un moment sans animation est sauté. `onFullscreen` signale le début et la fin
 * de ce qui occupe tout l'écran, y compris à l'arrêt.
 *
 * Chaque animation dure le temps prévu, quoi que fasse le navigateur ; celle qui
 * lève une erreur est retirée et la suivante commence. Les cartes sont rendues
 * telles quelles après chacune ; à `onEnd`, appelée une fois et jamais avant le
 * retour de cette fonction, d'y poser le nouvel état.
 *
 * L'arrêt renvoyé retire tout, sans `onEnd` ; sans effet une fois tout fini.
 */
export function playShow(
  view: HTMLElement,
  body: HTMLElement,
  cues: Cue[],
  scenes: Scenes,
  { onFullscreen, onEnd }: { onFullscreen(on: boolean): void; onEnd(): void },
): () => void {
  let queue = cues;
  let stage: SceneStage | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let fullscreen = false;

  const setFullscreen = (on: boolean): void => {
    if (on === fullscreen) return;
    fullscreen = on;
    onFullscreen(on);
  };
  const close = (): void => {
    clearTimeout(timer);
    stage?.stop();
    stage = null;
  };
  /** Animation en erreur : la suite, dès que le code en cours a fini. */
  const skip = (): void => {
    close();
    timer = setTimeout(next, 0);
  };
  const next = (): void => {
    close();
    const [cue, ...rest] = queue;
    queue = rest;
    if (!cue) {
      setFullscreen(false);
      onEnd();
      return;
    }
    const name = pickScene(scenes, cue.moment, lastPlayed);
    if (name === null) return skip();
    lastPlayed.set(cue.moment, name);
    const scene = scenes[name];
    setFullscreen(scene.fullscreen);
    timer = setTimeout(next, scene.ms);
    try {
      stage = createStage(view, body, scene.ms, skip);
      scene.play(stage, cue);
    } catch {
      skip();
    }
  };
  next();

  return () => {
    queue = [];
    close();
    setFullscreen(false);
  };
}
