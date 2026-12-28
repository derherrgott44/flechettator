import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeKiller } from '../../src/killer/engine';
import type { KillerSettings } from '../../src/killer/types';
import { killerBody } from '../../src/tv/killer';
import {
  createStage,
  cuesFor,
  pickScene,
  playShow,
  type Cue,
  type KillerMoment,
  type SceneInfo,
  type Scenes,
} from '../../src/tv/killer-show';
import type { SceneStage } from '../../src/tv/killer-scenes/stage';
import { fakeAnimate, removeFakeAnimate, type FakeAnimation } from './fake-animate';
import { fakeCanvas } from './fake-canvas';

const SETTINGS: KillerSettings = { lives: 5, doublesOnly: false };

let view: HTMLElement;
let body: HTMLElement;
let started: FakeAnimation[];

beforeEach(() => {
  vi.useFakeTimers();
  fakeCanvas();
  started = fakeAnimate();
  document.body.innerHTML = '<div></div>';
  view = document.querySelector('div')!;
  body = killerBody(['Léa', 'Tom', 'Zoé'], computeKiller([8, 15, 3], SETTINGS, []), SETTINGS);
  view.append(body);
});

afterEach(() => {
  removeFakeAnimate();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function cue(moment: KillerMoment, player = 0, target = 1): Cue {
  return { moment, player, target, lost: 1, lives: 5 };
}

function scene(moment: KillerMoment, play: SceneInfo['play'] = () => {}, { ms = 1000, fullscreen = false } = {}): SceneInfo {
  return { moment, ms, fullscreen, play };
}

const layer = (): Element | null => view.querySelector('.tv-effects');

describe('suite d’animations d’une saisie', () => {
  it('devient Killer', () => {
    expect(cuesFor({ kind: 'killer', player: 2 }, 5, [0, 1, 2])).toEqual([
      { moment: 'killer', player: 2, target: 2, lost: 0, lives: 5 },
    ]);
  });

  it('attaque simple, ou sur soi', () => {
    const hit = { kind: 'hit', player: 0, lost: 2, out: false, duel: false } as const;
    expect(cuesFor({ ...hit, target: 1 }, 4, [0, 1, 2])).toEqual([
      { moment: 'attack', player: 0, target: 1, lost: 2, lives: 4 },
    ]);
    expect(cuesFor({ ...hit, target: 0 }, 4, [0, 1, 2]).map((c) => c.moment)).toEqual(['self']);
  });

  it('élimination à 3 joueurs : puis duel des deux survivants, dans l’ordre de jeu', () => {
    const out = { kind: 'hit', player: 2, target: 1, lost: 1, out: true, duel: true } as const;
    const cues = cuesFor(out, 1, [0, 2]);
    expect(cues.map((c) => c.moment)).toEqual(['attack', 'out', 'duel']);
    expect(cues[1]).toMatchObject({ player: 2, target: 1, lives: 1 });
    expect(cues[2]).toMatchObject({ player: 0, target: 2 });
    expect(cuesFor({ ...out, player: 1 }, 1, [0, 2]).map((c) => c.moment)).toEqual(['self', 'out', 'duel']);
  });

  it('élimination sans duel : à 2 joueurs, ou quand il en reste 3', () => {
    const out = { kind: 'hit', player: 0, target: 1, lost: 1, out: true, duel: false } as const;
    expect(cuesFor(out, 1, [0]).map((c) => c.moment)).toEqual(['attack', 'out']);
    expect(cuesFor(out, 1, [0, 2, 3]).map((c) => c.moment)).toEqual(['attack', 'out']);
  });
});

describe('tirage de l’animation', () => {
  const scenes: Scenes = {
    a: scene('attack'),
    b: scene('attack'),
    c: scene('attack'),
    alone: scene('killer'),
  };

  it('jamais deux fois de suite la même, et toutes sortent', () => {
    const last = new Map<KillerMoment, string>();
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const name = pickScene(scenes, 'attack', last)!;
      expect(name).not.toBe(last.get('attack'));
      last.set('attack', name);
      seen.add(name);
    }
    expect([...seen].sort()).toEqual(['a', 'b', 'c']);
  });

  it('une seule animation : toujours elle ; aucune : null', () => {
    const last = new Map<KillerMoment, string>([['killer', 'alone']]);
    expect(pickScene(scenes, 'killer', last)).toBe('alone');
    expect(pickScene(scenes, 'duel', last)).toBeNull();
  });

  it('tirage aux bornes : la première, puis la dernière', () => {
    expect(pickScene(scenes, 'attack', new Map(), () => 0)).toBe('a');
    expect(pickScene(scenes, 'attack', new Map(), () => 0.999)).toBe('c');
  });
});

describe('chargement', () => {
  afterEach(() => {
    vi.doUnmock('../../src/tv/killer-scenes/index');
    vi.doUnmock('virtual:killer-scenes-url');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  /** Tests qui ont appelé {@link failingLoads}. */
  let pages = 0;

  /**
   * Fichier des animations absent. Chrome garde l'échec d'une adresse, ce que
   * `vi.doMock` n'imite pas : les essais suivants chargent un module `data:`, que
   * Node garde de même, et qui note son adresse dans `asked`. Le `//` final
   * neutralise le « ?1 » ajouté après un échec ; le numéro qui le suit distingue
   * les tests, qui partagent la mémoire de Node.
   */
  async function failingLoads() {
    const asked: string[] = [];
    const server = { up: false };
    vi.stubGlobal('askScenes', (url: string) => {
      asked.push(url.slice(url.lastIndexOf('?')));
      if (!server.up) throw new Error('hors ligne');
      return { found: {} };
    });
    vi.resetModules();
    vi.doMock('../../src/tv/killer-scenes/index', () => {
      throw new Error('hors ligne');
    });
    vi.doMock('virtual:killer-scenes-url', () => ({
      default: 'data:text/javascript,export const scenes=globalThis.askScenes(import.meta.url)//' + ++pages,
    }));
    return { asked, server, ...(await import('../../src/tv/killer-show')) };
  }

  it('après un échec, l’adresse change à chaque essai, un seul à la fois', async () => {
    const { asked, server, loadScenes } = await failingLoads();
    expect(await loadScenes()).toBeNull();
    expect(asked).toEqual([]);
    const second = loadScenes();
    expect(loadScenes()).toBe(second);
    expect(await second).toBeNull();
    expect(asked).toEqual(['?1']);
    server.up = true;
    expect(await loadScenes()).toEqual({ found: {} });
    expect(asked).toEqual(['?1', '?2']);
    await loadScenes();
    expect(asked).toHaveLength(2);
  });

  it('fichier disparu du serveur (404), à distinguer d’une coupure', async () => {
    const { server, loadScenes, scenesMissing } = await failingLoads();
    let status = 404;
    const entries = vi.fn(() => [{ responseStatus: status }] as unknown as PerformanceEntryList);
    vi.stubGlobal('performance', { now: () => 0, getEntriesByName: entries });
    expect(scenesMissing()).toBe(false);
    await loadScenes();
    expect(scenesMissing()).toBe(true);
    status = 0;
    await loadScenes();
    expect(scenesMissing()).toBe(false);
    status = 404;
    await loadScenes();
    expect(scenesMissing()).toBe(true);
    server.up = true;
    await loadScenes();
    expect(scenesMissing()).toBe(false);
  });

  it('une seule fois ; après un échec, le prochain appel réessaie', async () => {
    let tries = 0;
    vi.resetModules();
    vi.doMock('../../src/tv/killer-scenes/index', () => {
      tries++;
      throw new Error('fichier absent');
    });
    const { loadScenes } = await import('../../src/tv/killer-show');
    expect(await loadScenes()).toBeNull();
    expect(tries).toBe(1);
    vi.doUnmock('../../src/tv/killer-scenes/index');
    const loaded = await loadScenes();
    expect(Object.keys(loaded!).length).toBeGreaterThan(0);
    expect(loadScenes()).toBe(loadScenes());
    expect(await loadScenes()).toBe(loaded);
  });
});

describe('enchaînement', () => {
  /** Lance `cues` et note les appels ; `log` : scènes jouées et plein écran. */
  function run(cues: Cue[], scenes: Scenes) {
    const onEnd = vi.fn();
    const wide: boolean[] = [];
    const stop = playShow(view, body, cues, scenes, { onEnd, onFullscreen: (on) => wide.push(on) });
    return { onEnd, wide, stop };
  }

  it('chaque animation dure `ms`, puis la suivante, puis la fin, une seule fois', () => {
    const played: string[] = [];
    const scenes: Scenes = {
      hit: scene('attack', (_, c) => played.push(`hit ${c.target}`)),
      fall: scene('out', () => played.push('fall'), { ms: 2000, fullscreen: true }),
      versus: scene('duel', () => played.push('versus'), { ms: 500, fullscreen: true }),
    };
    const { onEnd, wide } = run([cue('attack'), cue('out'), cue('duel')], scenes);
    expect(played).toEqual(['hit 1']);
    expect(wide).toEqual([]);
    vi.advanceTimersByTime(999);
    expect(played).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(played).toEqual(['hit 1', 'fall']);
    expect(wide).toEqual([true]);
    vi.advanceTimersByTime(2000);
    expect(played).toHaveLength(3);
    // Deux scènes plein écran de suite : la neige ne revient pas entre les deux.
    expect(wide).toEqual([true]);
    vi.advanceTimersByTime(499);
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(wide).toEqual([true, false]);
    expect(layer()).toBeNull();
    vi.advanceTimersByTime(10_000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('arrêt : tout est retiré, le plein écran aussi, sans appel à la fin', () => {
    const scenes: Scenes = {
      fall: scene('out', (stage) => stage.animate(stage.layer, [{ opacity: 0 }], 800), { fullscreen: true }),
    };
    const { onEnd, wide, stop } = run([cue('out')], scenes);
    vi.advanceTimersByTime(300);
    expect(layer()).not.toBeNull();
    stop();
    expect(layer()).toBeNull();
    expect(wide).toEqual([true, false]);
    expect(started[0].state).toBe('canceled');
    expect(vi.getTimerCount()).toBe(0);
    stop();
    expect(wide).toEqual([true, false]);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it.each<[string, SceneInfo['play']]>([
    ['au lancement', () => { throw new Error('scène'); }],
    ['dans une minuterie', (stage) => stage.at(10, () => { throw new Error('scène'); })],
    ['dans un dessin', (stage) => stage.paint(1, () => { throw new Error('scène'); })],
  ])('erreur %s : calque retiré, la suite est jouée, fin appelée une fois', (_, play) => {
    const next = vi.fn();
    const { onEnd } = run([cue('attack'), cue('out')], { bad: scene('attack', play), fall: scene('out', next) });
    // Jamais avant que l'appelant ait reçu l'arrêt.
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(50);
    expect(next).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(layer()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('mesure impossible : le cadre ne reste pas à l’écran', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => {
      throw new Error('mesure');
    });
    const { onEnd } = run([cue('attack')], { hit: scene('attack') });
    expect(layer()).toBeNull();
    vi.advanceTimersByTime(10);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(layer()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('aucune animation pour ces moments : fin aussitôt, mais pas avant le retour', () => {
    const { onEnd } = run([cue('duel')], { hit: scene('attack') });
    expect(onEnd).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe('scène', () => {
  function open(onError = vi.fn()): SceneStage {
    return createStage(view, body, 5000, onError);
  }

  it('joueurs : nom, numéro et couleur de leur carte', () => {
    const stage = open();
    expect(stage.who(1)).toEqual({ name: 'Tom', number: 15, color: '#4da3ff' });
    expect(stage.cards).toHaveLength(3);
  });

  it('positions mesurées sur les cartes, dans le repère de 960 × 540', () => {
    // Fenêtre de 1920 × 1080 : tout est à l'échelle 2.
    const rect = (left: number, top: number, width: number, height: number) => new DOMRect(left, top, width, height);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      if (this.classList.contains('tv-heart')) return rect(660, 700, 80, 80);
      if (this.classList.contains('tv-card')) return rect(600, 200, 500, 600);
      return rect(0, 0, 1920, 1080);
    });
    const stage = open();
    expect(stage.mid(1)).toEqual([425, 250]);
    expect(stage.heartAt(1, 0)).toEqual([350, 370]);
  });

  it('cœurs brisés un à un, du dernier au premier ; rendus à l’arrêt', () => {
    const before = body.outerHTML;
    const full = (): number => stage.cards[1].querySelectorAll('.tv-heart:not(.lost)').length;
    const stage = open();
    stage.loseHearts(1, 5, 3, 200);
    expect(full()).toBe(5);
    const seen = [0, 200, 180, 180].map((ms) => {
      vi.advanceTimersByTime(ms);
      return full();
    });
    expect(seen).toEqual([5, 4, 3, 2]);
    expect(stage.cards[1].querySelectorAll('.tv-heart')[4].classList.contains('lost')).toBe(true);
    expect(stage.layer.childElementCount).toBeGreaterThan(0);
    stage.stop();
    expect(body.outerHTML).toBe(before);
  });

  it('cœurs brisés autrement : le dessin de l’animation remplace les deux moitiés', () => {
    const stage = open();
    const boom = vi.fn();
    stage.loseHearts(1, 5, 2, 0, boom);
    vi.advanceTimersByTime(1000);
    expect(boom).toHaveBeenCalledTimes(2);
    // Loin de la fin : durée normale d'une chute.
    expect(boom).toHaveBeenLastCalledWith([0, 0], 850);
    expect(stage.layer.childElementCount).toBe(0);
  });

  it('dessin : `t` suit l’horloge réelle même si une image tarde, `dt` est borné ; retiré à la fin', () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
    const stage = open();
    const seen: [number, number][] = [];
    stage.paint(2, (_, t, dt) => seen.push([t, dt]));
    expect(stage.layer.querySelector('canvas')).not.toBeNull();
    // Une image à 16 ms, puis une seconde de retard.
    for (const now of [5000, 5016, 6016, 7000]) frames.shift()!(now);
    expect(seen).toEqual([[0, 0], [0.016, 0.016], [1.016, 0.05]]);
    expect(stage.layer.querySelector('canvas')).toBeNull();
    expect(frames).toEqual([]);
  });

  it('dessin limité à une zone : canvas à sa place et à sa taille, repère de l’écran gardé, zone seule effacée', () => {
    const ctx = { save: vi.fn(), restore: vi.fn(), setTransform: vi.fn(), clearRect: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as null);
    const stage = open();
    const frame = vi.fn();
    stage.paint(1, frame, 0.5, undefined, { left: -240, top: 104, width: 1440, height: 416 });
    const canvas = stage.layer.querySelector('canvas')!;
    expect(canvas.style).toMatchObject({ left: '-240px', top: '104px', width: '1440px', height: '416px' });
    expect([canvas.width, canvas.height]).toEqual([720, 208]);
    vi.advanceTimersByTime(20);
    expect(frame).toHaveBeenCalled();
    // Le coin de la zone, (-240, 104) à l'écran, tombe sur le coin du canvas.
    expect(ctx.setTransform).toHaveBeenLastCalledWith(0.5, 0, 0, 0.5, 120, -52);
    expect(ctx.clearRect).toHaveBeenLastCalledWith(-240, 104, 1440, 416);
    stage.stop();
  });

  it('canvas indisponible : dessin ignoré', () => {
    vi.restoreAllMocks();
    fakeCanvas(false);
    const stage = open();
    const frame = vi.fn();
    stage.paint(1, frame);
    vi.advanceTimersByTime(500);
    expect(frame).not.toHaveBeenCalled();
    expect(stage.layer.childElementCount).toBe(0);
  });

  it('arrêt : minuteries, animations et dessins annulés, calque vide, styles des cartes rendus', () => {
    const before = body.outerHTML;
    const stage = open();
    const late = vi.fn();
    stage.at(500, late);
    stage.paint(5, () => {});
    stage.animate(stage.cards[0], [{ opacity: 0 }], 900);
    stage.cards[0].style.visibility = 'hidden';
    stage.cards[1].querySelector<HTMLElement>('.tv-card-number')!.style.opacity = '0';
    vi.advanceTimersByTime(100);
    stage.stop();
    expect(body.outerHTML).toBe(before);
    expect(stage.layer.childElementCount).toBe(0);
    expect(layer()).toBeNull();
    expect(started.every((a) => a.state !== 'running')).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(1000);
    expect(late).not.toHaveBeenCalled();
  });
});
