import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KillerSettings } from '../../src/killer/types';
import type { NumbersMessage } from '../../src/tv/protocol';
import { onPublish } from '../../src/tv/publish';
import { NUMBERS_MS, announceNumbers } from '../../src/ui/killer-numbers';
import { PLAYER_COLORS } from '../../src/ui/player-colors';

const SETTINGS: KillerSettings = { lives: 3, doublesOnly: true };

/** Conteneur quelconque : l'annonce ne dépend pas de l'écran qui la demande. */
let container: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div id="hote"></div>';
  container = document.querySelector<HTMLElement>('#hote')!;
});

afterEach(() => {
  onPublish(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function panel(): HTMLElement | null {
  return container.querySelector<HTMLElement>('.order-reveal');
}

function rows(): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('.order-reveal li')];
}

describe('announceNumbers', () => {
  it('annonce une ligne par joueur, à sa couleur', () => {
    // random() = 0 : Fisher-Yates sur 1 à 20 commence par 2, 3, 4.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    void announceNumbers(container, ['Tom', 'Léa', 'Max'], SETTINGS);
    expect(panel()?.querySelector('h2')?.textContent).toBe('Numéros');
    expect(panel()?.classList).toContain('count-3');
    expect(rows().map((row) => row.textContent)).toEqual(['Tom → 2', 'Léa → 3', 'Max → 4']);
    expect(rows().map((row) => row.style.getPropertyValue('--color'))).toEqual(PLAYER_COLORS.slice(0, 3));
  });

  it('se ferme seule après 4 secondes et rend les numéros affichés', async () => {
    const done = vi.fn();
    void announceNumbers(container, ['Tom', 'Léa'], SETTINGS).then(done);
    const shown = rows().map((row) => Number(row.textContent!.split(' → ')[1]));
    expect(NUMBERS_MS).toBe(4000);
    await vi.advanceTimersByTimeAsync(3999);
    expect(done).not.toHaveBeenCalled();
    expect(panel()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledExactlyOnceWith(shown);
    expect(panel()).toBeNull();
  });

  it('ignore un toucher pendant les 300 premières ms, puis se ferme au premier', async () => {
    const result = announceNumbers(container, ['Tom', 'Léa'], SETTINGS);
    await vi.advanceTimersByTimeAsync(100);
    panel()!.click();
    expect(panel()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(199);
    panel()!.click();
    expect(panel()).not.toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    panel()!.click();
    expect(panel()).toBeNull();
    expect(await result).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('un toucher ignoré ne prolonge pas l’affichage', async () => {
    const done = vi.fn();
    void announceNumbers(container, ['Tom', 'Léa'], SETTINGS).then(done);
    await vi.advanceTimersByTimeAsync(100);
    panel()!.click();
    await vi.advanceTimersByTimeAsync(NUMBERS_MS - 100);
    expect(done).toHaveBeenCalledOnce();
  });

  it('rend null si l’écran a été quitté', async () => {
    const result = announceNumbers(container, ['Tom', 'Léa'], SETTINGS);
    container.remove();
    await vi.advanceTimersByTimeAsync(NUMBERS_MS);
    expect(await result).toBeNull();
  });

  it('envoie une seule fois les mêmes numéros à la télé', async () => {
    const sent: unknown[] = [];
    onPublish((message) => sent.push(message));
    const result = announceNumbers(container, ['Tom', 'Léa'], SETTINGS);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(NUMBERS_MS);
    const expected: NumbersMessage = {
      t: 'numbers',
      players: ['Tom', 'Léa'],
      numbers: (await result)!,
      settings: SETTINGS,
    };
    expect(sent).toEqual([expected]);
  });

  it('envoi impossible : l’annonce du téléphone continue', async () => {
    onPublish(() => {
      throw new Error('liaison fermée');
    });
    const result = announceNumbers(container, ['Tom', 'Léa'], SETTINGS);
    await vi.advanceTimersByTimeAsync(NUMBERS_MS);
    expect(await result).toHaveLength(2);
  });
});

describe('tirage animé des numéros', () => {
  /** Rouleaux en marche : jsdom n'anime rien, leur fin est déclenchée à la main. */
  let reels: { onfinish?: () => void }[];

  beforeEach(() => {
    reels = [];
    Element.prototype.animate = function (this: Element) {
      const animation = {};
      if (this.closest('.number-reel')) reels.push(animation);
      return animation as Animation;
    };
    navigator.vibrate = vi.fn(() => true);
  });
  afterEach(() => {
    delete (Element.prototype as { animate?: unknown }).animate;
    delete (navigator as { vibrate?: unknown }).vibrate;
  });

  const rolling = (): number => container.querySelectorAll('.rolling > .number-reel').length;

  it('un rouleau par joueur, qui finit sur son numéro et s’arrête à son tour', async () => {
    const result = announceNumbers(container, ['Tom', 'Léa'], SETTINGS);
    expect(rolling()).toBe(2);
    const last = [...container.querySelectorAll('.number-reel')].map((reel) => Number(reel.textContent!.split('\n').at(-1)));
    reels[0].onfinish!();
    expect(rolling()).toBe(1);
    expect(navigator.vibrate).toHaveBeenCalledOnce();
    reels[1].onfinish!();
    expect(rolling()).toBe(0);
    await vi.advanceTimersByTimeAsync(NUMBERS_MS);
    expect(await result).toEqual(last);
  });

  it('un toucher montre tous les numéros, le suivant ferme', async () => {
    const result = announceNumbers(container, ['Tom', 'Léa'], SETTINGS);
    await vi.advanceTimersByTimeAsync(300);
    panel()!.click();
    expect(rolling()).toBe(0);
    expect(panel()).not.toBeNull();
    panel()!.click();
    expect(panel()).toBeNull();
    expect(await result).toHaveLength(2);
  });

  it('pas de vibration si l’écran a été quitté', () => {
    void announceNumbers(container, ['Tom', 'Léa'], SETTINGS);
    container.remove();
    reels[0].onfinish!();
    expect(navigator.vibrate).not.toHaveBeenCalled();
  });
});
