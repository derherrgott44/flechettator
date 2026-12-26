import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeState } from '../../src/cricket/engine';
import type { Mark } from '../../src/cricket/types';
import { canAnimate, throwDart, traceMark, type DartThrow } from '../../src/tv/effects';
import type { Dart } from '../../src/x01/types';
import { fakeAnimate, removeFakeAnimate, type FakeAnimation } from './fake-animate';

const FLIGHT_MS = 330;
const RED = '#ff5a68';

let started: FakeAnimation[];
let container: HTMLElement;
let calls: string[];

beforeEach(() => {
  vi.useFakeTimers();
  started = fakeAnimate();
  document.body.innerHTML = '<main></main>';
  container = document.querySelector('main')!;
  calls = [];
});

afterEach(() => {
  removeFakeAnimate();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function expectNothingLeft(): void {
  expect(started.filter((a) => a.state === 'running')).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
}

it('animations possibles : ni réduites, ni absentes du navigateur', () => {
  expect(canAnimate()).toBe(true);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  expect(canAnimate()).toBe(false);
  vi.unstubAllGlobals();
  removeFakeAnimate();
  expect(canAnimate()).toBe(false);
});

describe('fléchette', () => {
  let score: HTMLElement;

  function launch(options: Partial<DartThrow> = {}): () => void {
    score = document.createElement('div');
    return throwDart(container, {
      dart: { kind: 'dart', segment: 20, multiplier: 3 },
      color: RED,
      at: [700, 200],
      last: false,
      from: 501,
      to: 441,
      onImpact() {
        calls.push('impact');
        return score;
      },
      onEnd: () => calls.push('fin'),
      ...options,
    });
  }

  it('vol, impact, défilement puis fin, une seule fois chacun', () => {
    launch();
    vi.advanceTimersByTime(FLIGHT_MS - 1);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual(['impact']);
    expect(score.textContent).toBe('501');
    vi.advanceTimersByTime(400);
    expect(score.textContent).toBe('441');
    expect(calls).toEqual(['impact']);
    vi.advanceTimersByTime(2000);
    expect(calls).toEqual(['impact', 'fin']);
    expect(container.childElementCount).toBe(0);
    expectNothingLeft();
  });

  it('aux couleurs du joueur, sans HTML ni accès aux lecteurs d’écran', () => {
    launch();
    expect(container.querySelector('.tv-dart [fill="#ff5a68"]')).not.toBeNull();
    expect(container.querySelector('.tv-effects')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('dernière de la volée : elle reste plantée une demi-seconde après l’impact', () => {
    launch({ last: true });
    vi.advanceTimersByTime(FLIGHT_MS + 499);
    expect(container.querySelector('.tv-dart')).not.toBeNull();
    expect(calls).toEqual(['impact']);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual(['impact', 'fin']);
    expect(container.childElementCount).toBe(0);
    expectNothingLeft();
  });

  it.each<[string, Dart, boolean]>([
    ['T20', { kind: 'dart', segment: 20, multiplier: 3 }, true],
    ['raté', { kind: 'dart', segment: 0, multiplier: 1 }, false],
  ])('%s : onde seulement si elle se plante', (_, dart, ring) => {
    launch({ dart });
    vi.advanceTimersByTime(FLIGHT_MS);
    expect(container.querySelector('.tv-ring') !== null).toBe(ring);
  });

  it.each([100, 400, 700])('arrêt après %i ms : score final écrit, plus rien ne tourne, pas de fin annoncée', (elapsed) => {
    const stop = launch();
    vi.advanceTimersByTime(elapsed);
    stop();
    if (elapsed > FLIGHT_MS) expect(score.textContent).toBe('441');
    expect(container.childElementCount).toBe(0);
    expectNothingLeft();
    vi.advanceTimersByTime(3000);
    stop();
    expect(calls).toEqual(elapsed > FLIGHT_MS ? ['impact'] : []);
  });
});

describe('marque', () => {
  const targets = [20, 19];

  /** Grille réduite à ce que l'effet utilise, dans l'état donné par `log`. */
  function trace(log: Mark[], players: number): () => void {
    const before = computeState(players, log.slice(0, -1), targets);
    const after = computeState(players, log, targets);
    const body = document.createElement('div');
    body.innerHTML =
      targets.map((t) => `<div class="tv-number" data-target="${t}">${t}</div>`).join('') +
      after.players
        .map(
          (p, i) =>
            `<div class="tv-player" data-player="${i}">` +
            targets
              .map((t) => `<div class="tv-marks" data-target="${t}"><svg>${'<path/>'.repeat(Math.min(3, p.marks[t]))}</svg></div>`)
              .join('') +
            `<div class="tv-score">${p.score}</div></div>`,
        )
        .join('');
    container.append(body);
    const html = body.innerHTML;
    const stop = traceMark(container, { body, mark: log.at(-1)!, color: RED, before, after, onEnd: () => calls.push('fin') });
    return () => {
      stop();
      expect(body.innerHTML).toBe(html);
    };
  }

  const mark = (player: number, target: number, count = 1): Mark[] =>
    Array.from({ length: count }, () => ({ player, target }));

  it.each<[string, Mark[]]>([
    ['trait', mark(0, 20)],
    ['fermeture', mark(0, 20, 3)],
    ['points', mark(0, 20, 5)],
    ['colonne fermée par tous', [...mark(1, 20, 3), ...mark(0, 20, 3)]],
  ])('%s : la grille n’est changée ni après la fin, ni après un arrêt', (_, log) => {
    const stop = trace(log, 2);
    vi.advanceTimersByTime(3000);
    expect(calls).toEqual(['fin']);
    expectNothingLeft();
    stop();
    for (const elapsed of [0, 200, 500, 650]) {
      container.replaceChildren();
      const interrupt = trace(log, 2);
      vi.advanceTimersByTime(elapsed);
      interrupt();
      expectNothingLeft();
    }
    expect(calls).toEqual(['fin']);
  });

  it.each([0, 400, 749, 760, 900])('points, arrêt après %i ms : total exact écrit aussitôt', (elapsed) => {
    const stop = trace(mark(0, 20, 5), 2);
    const score = container.querySelector('.tv-score')!;
    vi.advanceTimersByTime(elapsed);
    expect(score.textContent).not.toBe('40');
    stop();
    expect(score.textContent).toBe('40');
    expectNothingLeft();
    vi.advanceTimersByTime(3000);
    expect(score.textContent).toBe('40');
    expect(calls).toEqual([]);
  });

  it('seule la case touchée attend la fin de son tracé pour s’éteindre', () => {
    trace([...mark(1, 20, 3), ...mark(2, 20, 3), ...mark(0, 20, 3)], 3);
    const delays = started.filter((a) => a.target.classList.contains('tv-lit')).map((a) => a.delay);
    expect(delays[0]).toBe(0);
    expect(delays[1]).toBeGreaterThanOrEqual(400);
    expect(delays.slice(2)).toEqual([180, 270]);
  });
});
