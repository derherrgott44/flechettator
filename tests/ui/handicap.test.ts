import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import { computeKiller } from '../../src/killer/engine';
import { loadGame, loadHandicaps, parseSavedGame, saveGameKind, saveHandicaps, saveRandomOrder, saveX01Game } from '../../src/storage';
import type { SetupMessage } from '../../src/tv/protocol';
import { onPublish } from '../../src/tv/publish';
import { killerBody } from '../../src/tv/killer';
import { handicapSummary, startValues } from '../../src/ui/handicap';
import { onKillerVictory } from '../../src/ui/killer-game';
import { navigate } from '../../src/ui/router';
import { showKillerVictory, showX01Victory } from '../../src/ui/victory';
import { onX01Victory } from '../../src/ui/x01-game';
import { computeX01 } from '../../src/x01/engine';

let app: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  onPublish(null);
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
});

function $(selector: string): HTMLButtonElement {
  const el = document.querySelector<HTMLButtonElement>(selector);
  if (!el) throw new Error(`élément introuvable : ${selector}`);
  return el;
}

/** Préparation du jeu `kind` avec les joueurs `names`. */
function prepare(kind: 'x01' | 'killer' | 'cricket', names: string[]): void {
  saveGameKind(kind);
  navigate('setup');
  $(`[data-count="${names.length}"]`).click();
  app.querySelectorAll<HTMLInputElement>('.player-name').forEach((input, i) => {
    input.value = names[i];
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const less = (name: string): HTMLButtonElement => $(`[aria-label="Moins pour ${name}"]`);
const more = (name: string): HTMLButtonElement => $(`[aria-label="Plus pour ${name}"]`);
const values = (): string[] =>
  [...document.querySelectorAll('.handicap-list output')].map((el) => el.firstChild!.textContent!);
const summary = (): string => $('.handicap small').textContent!;

describe('calcul des départs', () => {
  it('ajoute l’écart de chacun, sans tenir compte de la casse, dans les bornes du jeu', () => {
    const gaps = new Map([['léa', -100], ['tom', -400]]);
    expect(startValues('x01', 501, ['Zoé', ' LÉA ', 'Tom'], gaps)).toEqual([501, 401, 101]);
    expect(startValues('x01', 301, ['Zoé', 'Léa', 'Tom'], gaps)).toEqual([301, 201, 101]);
    expect(startValues('killer', 5, ['Zoé', 'Léa'], new Map([['zoé', 2], ['léa', -9]]))).toEqual([5, 1]);
  });

  it('ne donne rien si tous partent du même point, ou en solo', () => {
    expect(startValues('x01', 501, ['Léa', 'Tom'], new Map([['max', -100]]))).toBeUndefined();
    expect(startValues('killer', 5, ['Léa', 'Tom'], new Map([['léa', 1]]))).toBeUndefined();
    expect(startValues('x01', 501, ['Léa'], new Map([['léa', -100]]))).toBeUndefined();
  });

  it('un départ libre hors des bornes les élargit', () => {
    expect(startValues('x01', 50, ['Léa', 'Tom'], new Map([['léa', -50], ['tom', 50]]))).toEqual([50, 100]);
    expect(startValues('x01', 2000, ['Léa', 'Tom'], new Map([['léa', 50], ['tom', -100]]))).toEqual([2000, 1900]);
  });

  it('résume les écarts réels', () => {
    const gaps = new Map([['léa', -100], ['tom', 50]]);
    expect(handicapSummary('x01', 501, ['Léa', 'Zoé', 'Tom'], gaps)).toBe('Léa −100 · Tom +50');
  });
});

describe('préparation', () => {
  it('règle, résume, mémorise et applique les scores de départ', () => {
    prepare('x01', ['Tom', 'Léa', 'Zoé']);
    expect(summary()).toBe('Aucun');
    $('.handicap').click();
    expect(values()).toEqual(['501', '501', '501']);
    less('Léa').click();
    less('Léa').click();
    more('Zoé').click();
    expect(values()).toEqual(['501', '401', '551']);
    $('#handicap-done').click();
    expect(document.querySelector('.dialog')).toBeNull();
    expect(summary()).toBe('Léa −100 · Zoé +50');
    expect([...loadHandicaps().x01]).toEqual([['léa', -100], ['zoé', 50]]);

    $('[data-preset="301"]').click();
    expect(summary()).toBe('Léa −100 · Zoé +50');
    $('.start-game').click();
    expect(loadGame()).toMatchObject({ game: { settings: { start: 301, starts: [301, 201, 351] } } });
    expect($('.x01-rules').textContent).toBe('Sortie double · Handicap');
  });

  it('retrouve le handicap d’un joueur à la préparation suivante', () => {
    saveHandicaps({ x01: new Map([['léa', -100]]), cricket: new Map(), killer: new Map(), clock: new Map() });
    prepare('x01', ['léa', 'Max']);
    expect(summary()).toBe('léa −100');
    $('[data-kind="killer"]').click();
    expect(summary()).toBe('Aucun');
  });

  it('bloque − et + aux bornes du Killer', () => {
    prepare('killer', ['Tom', 'Léa']);
    $('.handicap').click();
    expect(more('Tom').disabled).toBe(true);
    for (let i = 0; i < 4; i++) less('Tom').click();
    expect(values()).toEqual(['1', '5']);
    expect(less('Tom').disabled).toBe(true);
    expect(document.querySelectorAll('.handicap-list li:first-child .killer-heart')).toHaveLength(1);
  });

  it('Cricket : de 2 à 5 touches, en toutes lettres', () => {
    prepare('cricket', ['Tom', 'Léa', 'Zoé']);
    $('.handicap').click();
    expect($('.dialog-message').textContent).toBe('Touches pour fermer un numéro');
    more('Tom').click();
    more('Tom').click();
    less('Léa').click();
    expect(values()).toEqual(['5', '2', '3']);
    expect([more('Tom').disabled, less('Léa').disabled]).toEqual([true, true]);
    $('#handicap-done').click();
    expect(summary()).toBe('Tom 5 touches · Léa 2 touches');
    $('.start-game').click();
    expect(loadGame()).toMatchObject({ game: { game: 'cricket', closes: [5, 2, 3] } });
    expect([...document.querySelectorAll('.player-head-close')].map((el) => el.textContent)).toEqual(['5 touches', '2 touches', '\u00a0']);
    const cell = (player: number): HTMLButtonElement => $(`.cell[data-player="${player}"][data-target="20"]`);
    const steps = (player: number, touches: number): string[] =>
      Array.from({ length: touches }, () => {
        cell(player).click();
        return `${cell(player).dataset.symbol} ${cell(player).querySelectorAll('path').length}`;
      });
    expect(steps(0, 5)).toEqual(['slash 1', 'cross 2', 'cross 3', 'cross 4', 'closed 5']);
    expect(steps(1, 2)).toEqual(['cross 2', 'closed 3']);
    $('#undo').click();
    expect(cell(1).dataset.symbol).toBe('cross');
  });

  it('« Tout le monde à égalité » ne remet à zéro que les joueurs présents', () => {
    saveHandicaps({ x01: new Map([['léa', -100], ['absent', -50]]), cricket: new Map(), killer: new Map([['léa', -1]]), clock: new Map() });
    prepare('x01', ['Tom', 'Léa']);
    $('.handicap').click();
    $('#handicap-reset').click();
    expect(values()).toEqual(['501', '501']);
    expect(document.querySelector('.dialog')).not.toBeNull();
    expect(loadHandicaps()).toEqual({ x01: new Map([['absent', -50]]), cricket: new Map(), killer: new Map([['léa', -1]]), clock: new Map() });
  });

  it('attend des noms et un départ valables ; absent en solo', () => {
    prepare('x01', ['Tom', '']);
    expect($('.handicap').disabled).toBe(true);
    prepare('x01', ['Tom', 'tom']);
    expect($('.handicap').disabled).toBe(true);
    prepare('x01', ['Tom', 'Léa']);
    expect($('.handicap').disabled).toBe(false);
    $('[data-preset="custom"]').click();
    expect($('.handicap').disabled).toBe(true);
    prepare('x01', ['Tom']);
    expect(document.querySelector('.handicap')).toBeNull();
    prepare('cricket', ['Tom', 'Léa']);
    // Une sélection de numéros incomplète ne bloque que « Commencer ».
    $('[data-mode="custom"]').click();
    $('.target-chip[aria-pressed="true"]').click();
    expect($('.start-game').disabled).toBe(true);
    expect($('.handicap').disabled).toBe(false);
  });

  it('sans handicap, la partie est enregistrée comme avant', () => {
    prepare('x01', ['Tom', 'Léa']);
    $('.start-game').click();
    const saved = loadGame();
    expect(saved.status === 'ok' && saved.game.game === 'x01' && 'starts' in saved.game.settings).toBe(false);
  });

  it('l’affiche de la télé l’annonce, à côté de tous les autres réglages', async () => {
    const received: SetupMessage[] = [];
    onPublish((message) => {
      if (message.t === 'setup') received.push(message);
    });
    saveRandomOrder(true);
    localStorage.setItem('flechettator.x01', JSON.stringify({ preset: 501, doubleIn: true, doubleOut: true }));
    saveHandicaps({ x01: new Map([['léa', -100]]), cricket: new Map(), killer: new Map(), clock: new Map() });
    prepare('x01', ['Tom', 'Léa']);
    await Promise.resolve();
    expect(received.at(-1)!.options).toEqual(['Départ 501', 'Entrée double', 'Sortie double', 'Handicap', 'Ordre au sort']);
  });
});

describe('parties', () => {
  beforeEach(() => {
    onX01Victory(showX01Victory);
    onKillerVictory(showKillerVictory);
  });
  afterEach(() => {
    onX01Victory(null);
    onKillerVictory(null);
  });

  it('301 : chacun part de son score, un bust y revient', () => {
    const settings = { start: 301, starts: [101, 301], doubleIn: false, doubleOut: true };
    const state = computeX01(2, settings, [{ kind: 'volley', total: 180 }, { kind: 'volley', total: 100 }]);
    expect(state.players.map((p) => p.remaining)).toEqual([101, 201]);
    expect(state.players[0].lastVolley).toEqual({ points: 0, bust: true });
  });

  it('Killer : chacun a ses vies, et ses cœurs sur la télé', () => {
    const settings = { lives: 5 as const, doublesOnly: false, startLives: [5, 2] };
    const state = computeKiller([8, 15], settings, [
      { kind: 'dart', segment: 8, multiplier: 1 },
      { kind: 'dart', segment: 15, multiplier: 1 },
    ]);
    expect(state.players.map((p) => p.lives)).toEqual([5, 1]);
    const cards = [...killerBody(['Tom', 'Léa'], state, settings).querySelectorAll('.tv-card')];
    expect(cards.map((card) => card.querySelectorAll('.tv-heart').length)).toEqual([5, 2]);
    expect(cards.map((card) => card.querySelectorAll('.tv-heart.lost').length)).toEqual([0, 1]);
  });

  it('une sauvegarde aux handicaps invalides est refusée', () => {
    const x01 = (starts: unknown): unknown =>
      parseSavedGame({ v: 5, game: 'x01', players: ['A', 'B'], settings: { start: 501, doubleIn: false, doubleOut: true, starts }, log: [] });
    const killer = (startLives: unknown): unknown =>
      parseSavedGame({ v: 5, game: 'killer', players: ['A', 'B'], numbers: [1, 2], settings: { lives: 5, doublesOnly: false, startLives }, log: [] });
    expect(x01([501, 401])).not.toBeNull();
    expect(killer([5, 1])).not.toBeNull();
    const cricket = (closes: unknown): unknown =>
      parseSavedGame({ v: 5, game: 'cricket', players: ['A', 'B'], numbers: classicNumbers(), variant: 'standard', closes, log: [] });
    expect(cricket([5, 2])).not.toBeNull();
    for (const wrong of [[5], [5, 1], [6, 3], 4]) expect(cricket(wrong)).toBeNull();
    for (const wrong of [[501], [501, 1], [501, '401'], 'x', null]) expect(x01(wrong)).toBeNull();
    for (const wrong of [[5], [5, 0], [5, 6], [5, 1.5], {}]) expect(killer(wrong)).toBeNull();
  });

  it('des handicaps mémorisés illisibles sont ignorés', () => {
    localStorage.setItem('flechettator.handicaps', JSON.stringify({ x01: { léa: -100, tom: 'x', max: 0 }, killer: 3 }));
    expect(loadHandicaps()).toEqual({ x01: new Map([['léa', -100]]), cricket: new Map(), killer: new Map(), clock: new Map() });
  });

  it('« Rejouer » avec l’ordre aléatoire laisse à chacun son handicap', async () => {
    vi.useFakeTimers();
    try {
      saveRandomOrder(true);
      saveX01Game({
        players: ['Léa', 'Tom', 'Max'],
        settings: { start: 301, starts: [101, 201, 301], doubleIn: false, doubleOut: false },
        log: [{ kind: 'dart', segment: 20, multiplier: 3 }, { kind: 'dart', segment: 20, multiplier: 2 }, { kind: 'dart', segment: 1, multiplier: 1 }],
      });
      navigate('game');
      // random() = 0 : ordre [1, 2, 0] → Tom, Max, Léa.
      vi.spyOn(Math, 'random').mockReturnValue(0);
      $('#replay').click();
      await vi.advanceTimersByTimeAsync(10000);
      expect(loadGame()).toMatchObject({ game: { players: ['Tom', 'Max', 'Léa'], settings: { starts: [201, 301, 101] }, log: [] } });
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it('« Rejouer » au Killer aussi', async () => {
    vi.useFakeTimers();
    try {
      saveRandomOrder(true);
      saveHandicaps({ x01: new Map(), cricket: new Map(), killer: new Map([['tom', -4]]), clock: new Map() });
      prepare('killer', ['Léa', 'Tom']);
      vi.spyOn(Math, 'random').mockReturnValue(0);
      $('.start-game').click();
      await vi.advanceTimersByTimeAsync(20000);
      const first = loadGame();
      if (first.status !== 'ok' || first.game.game !== 'killer') throw new Error('partie attendue');
      const { players, settings } = first.game;
      expect(players).toEqual(['Tom', 'Léa']);
      expect(settings.startLives).toEqual([1, 5]);
      // Tom devient Killer puis se touche : il est éliminé.
      const hit = (): void => app.querySelector<HTMLButtonElement>('.killer-row .killer-claim, .killer-row .killer-hit')!.click();
      hit();
      await vi.advanceTimersByTimeAsync(2000);
      hit();
      await vi.advanceTimersByTimeAsync(5000);
      $('#replay').click();
      await vi.advanceTimersByTimeAsync(20000);
      expect(loadGame()).toMatchObject({ game: { players: ['Léa', 'Tom'], settings: { startLives: [5, 1] }, log: [] } });
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });
});
