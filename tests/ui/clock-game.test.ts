import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClockSettings } from '../../src/clock/types';
import { loadClockSettings, loadGame, parseSavedGame, saveClockGame } from '../../src/storage';
import { onPublish } from '../../src/tv/publish';
import { loadClock, navigate } from '../../src/ui/router';
import type { Dart } from '../../src/x01/types';

const $ = <T extends HTMLElement = HTMLButtonElement>(selector: string): T => document.querySelector<T>(selector)!;
const texts = (selector: string) => [...document.querySelectorAll(selector)].map((el) => el.textContent);
const tap = (label: string): void =>
  [...document.querySelectorAll<HTMLButtonElement>('button')].filter((el) => el.textContent === label).at(-1)!.click();
const dart = (segment: number, multiplier: Dart['multiplier'] = 1): Dart => ({ kind: 'dart', segment, multiplier });
const log = (): unknown => (loadGame() as { game: { log: unknown } }).game.log;
let vibrations: number[];

/** Ouvre une partie ; l'écran est chargé à la demande. */
async function open(settings: Partial<ClockSettings> = {}, darts: Dart[] = [], players = ['Tom', 'Léa']): Promise<void> {
  saveClockGame({ players, settings: { fast: false, bull: false, ...settings }, log: darts });
  navigate('game');
  await vi.waitFor(() => expect(document.querySelector('.clock')).not.toBeNull());
}

beforeEach(async () => {
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  vibrations = [];
  Object.defineProperty(navigator, 'vibrate', { value: (ms: number) => vibrations.push(ms), configurable: true });
  await loadClock();
});

afterEach(() => {
  onPublish(null);
  delete (navigator as { vibrate?: unknown }).vibrate;
});

describe('écran du Tour de l’horloge', () => {
  it('montre le numéro visé et avance ; la main passe après 3 fléchettes', async () => {
    await open();
    expect($('.clock-aim').textContent).toBe('1');
    expect($('.clock-below').textContent).toBe('puis 2');
    tap('Touché');
    tap('Raté');
    expect($('.clock-aim').textContent).toBe('2');
    expect([...document.querySelectorAll('.clock-darts i')].map((el) => el.className)).toEqual(['touched', 'missed', '']);
    tap('Touché');
    expect($('.clock-turn').textContent).toBe('Au tour de Léa');
    expect(texts('.clock-target')).toEqual(['3', '1']);
    expect(log()).toEqual([dart(1), dart(0), dart(2)]);
    expect(vibrations).toEqual([30, 30, 30]);
  });

  it('« plus vite » : quatre touches, deux seulement sur la bulle', async () => {
    await open({ fast: true, bull: true, starts: [15, 1] }, [dart(15), dart(16)]);
    expect(texts('.clock-key')).toEqual(['Raté', 'Simple', 'Double', 'Triple']);
    tap('Triple');
    for (let i = 0; i < 3; i++) tap('Raté');
    expect($('.clock-aim').textContent).toBe('20');
    expect($('.clock-below').textContent).toBe('puis la bulle');
    tap('Double');
    expect($('.clock-aim').textContent).toBe('Bulle');
    expect(texts('.clock-key')).toEqual(['Raté', 'Touché']);
    // Touches qui viennent de changer : le second appui d'un double toucher ne compte pas.
    tap('Touché');
    expect(document.querySelector('#victory')).toBeNull();
  });

  it('Corriger puis Rétablir ; une nouvelle fléchette vide la pile ; la télé suit', async () => {
    const lives: boolean[] = [];
    await open();
    onPublish((message) => void (message.t === 'state' && lives.push(message.live)));
    tap('Touché');
    $('#undo').click();
    expect($('.clock-aim').textContent).toBe('1');
    $('#redo').click();
    expect($('.clock-aim').textContent).toBe('2');
    expect(lives).toEqual([true, false, true]);
    $('#undo').click();
    tap('Raté');
    expect($('#redo').disabled).toBe(true);
  });

  it('victoire : numéros atteints, temps forts, horloge sur midi ; Corriger rouvre, Rejouer garde les handicaps', async () => {
    await open({ starts: [15, 5] }, [15, 16, 17, 0, 0, 0, 18, 19].map((n) => dart(n)));
    tap('Touché');
    expect($('.winner-name').textContent).toBe('Tom');
    expect(texts('.final-score')).toEqual(['Tom✓', 'Léa5']);
    expect(texts('.highlights li')).toEqual(['Tours joués2', 'Meilleure sérieTom6']);
    // Sans animations (jsdom), les aiguilles sont posées sur la cible.
    expect(document.querySelectorAll('.victory-panel > .clock-noon > path[stroke="#15161a"]')).toHaveLength(2);
    expect(document.querySelector('canvas')).toBeNull();
    $('#victory-undo').click();
    expect($('.clock-aim').textContent).toBe('20');
    $('#redo').click();
    $('#replay').click();
    await vi.waitFor(() => expect($('.clock-aim').textContent).toBe('15'));
    expect(loadGame()).toMatchObject({ game: { settings: { starts: [15, 5] }, log: [] } });
  });

  it('écran quitté avant la fin du chargement : rien ne s’affiche par-dessus', async () => {
    saveClockGame({ players: ['Tom'], settings: { fast: false, bull: false }, log: [] });
    navigate('game');
    navigate('home');
    await loadClock();
    await Promise.resolve();
    expect(document.querySelector('.clock')).toBeNull();
    expect(document.querySelector('.home')).not.toBeNull();
  });
});

describe('préparation et sauvegarde du Tour de l’horloge', () => {
  it('réglages mémorisés, handicap, puis partie lancée', async () => {
    navigate('setup');
    $('[data-kind="clock"]').click();
    $('.clock-fast').click();
    $('.clock-bull').click();
    expect(loadClockSettings()).toEqual({ fast: true, bull: true });
    ['Tom', 'Zoé'].forEach((name, i) => {
      const input = document.querySelectorAll<HTMLInputElement>('.player-row input')[i];
      input.value = name;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    $('.handicap').click();
    expect($('.dialog-message').textContent).toBe('Premier numéro à toucher');
    $('[aria-label="Plus pour Zoé"]').click();
    expect($('[aria-label="Moins pour Tom"]').disabled).toBe(true);
    $('#handicap-done').click();
    expect($('.handicap small').textContent).toBe('Zoé part du 2');
    $('.start-game').click();
    await vi.waitFor(() => expect(document.querySelector('.clock')).not.toBeNull());
    expect(loadGame()).toMatchObject({ game: { game: 'clock', settings: { fast: true, bull: true, starts: [1, 2] } } });
  });

  it('refuse une sauvegarde aux réglages invalides', () => {
    const saved = (settings: unknown): unknown => parseSavedGame({ v: 5, game: 'clock', players: ['A', 'B'], settings, log: [] });
    expect(saved({ fast: true, bull: false, starts: [1, 15] })).not.toBeNull();
    for (const wrong of [null, {}, { fast: 1, bull: false }, { fast: true, bull: false, starts: [1] }, { fast: true, bull: false, starts: [0, 16] }]) {
      expect(saved(wrong)).toBeNull();
    }
  });
});
