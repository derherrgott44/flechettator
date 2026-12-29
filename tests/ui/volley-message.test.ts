import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearBack, onBack } from '../../src/ui/back';
import { openDialog } from '../../src/ui/dialog';
import { PLAYER_COLORS } from '../../src/ui/player-colors';
import { VOLLEY_MESSAGE_MS } from '../../src/ui/volley-effects';
import { showVolleyMessage } from '../../src/ui/volley-message';
import { installCloseWatcher, pressBack, pressEscapeKey } from './fake-close-watcher';

let parent: HTMLElement;
let trigger: HTMLButtonElement;
let status: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<main id="app"><button type="button" id="trigger">Valider</button><div role="status"></div></main>';
  parent = document.querySelector<HTMLElement>('#app')!;
  trigger = document.querySelector<HTMLButtonElement>('#trigger')!;
  status = document.querySelector<HTMLElement>('[role="status"]')!;
});

afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function overlay(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.volley-message');
}

function text(part: string): string | null | undefined {
  return overlay()?.querySelector(`.volley-message-${part}`)?.textContent;
}

/** Affiche un message de Léa, 100 points, reste 401 et couleur du 1er joueur sauf mention contraire. */
function show(message: Partial<Parameters<typeof showVolleyMessage>[2]> = {}): () => void {
  return showVolleyMessage(parent, status, {
    name: 'Léa',
    points: 100,
    bust: false,
    opened: true,
    remaining: 401,
    color: PLAYER_COLORS[0],
    ...message,
  });
}

function pressEscape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
}

function pointer(type: string, target: EventTarget = overlay()!, pointerId = 1): void {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId }));
}

describe('message de fin de volée', () => {
  it.each([
    ['volée normale', { points: 99, bust: false, remaining: 402 }, '99', 'reste 402', null],
    ['100 : félicitée', { points: 100, bust: false, remaining: 401 }, '100', 'reste 401', 'Bravo !'],
    ['139', { points: 139, bust: false, remaining: 362 }, '139', 'reste 362', 'Bravo !'],
    ['140 : félicitée plus fort', { points: 140, bust: false, remaining: 361 }, '140', 'reste 361', 'Magnifique !'],
    ['180', { points: 180, bust: false, remaining: 321 }, '180 !', 'reste 321', 'Incroyable !'],
    ['volée à zéro', { points: 0, bust: false, remaining: 401 }, '0', 'reste 401', null],
    ['bust', { points: 0, bust: true, remaining: 81 }, 'Bust !', 'reste 81', null],
  ])('contenu : %s', (_, message, score, remaining, praise) => {
    show(message);
    expect(overlay()!.parentElement).toBe(parent);
    // Annoncé par la zone permanente ; le message visible n'est pas lu en double.
    expect(status.textContent).toBe(['Léa', praise, score, remaining].filter(Boolean).join(', '));
    expect(overlay()!.hasAttribute('role')).toBe(false);
    expect(overlay()!.getAttribute('aria-hidden')).toBe('true');
    expect(text('name')).toBe('Léa');
    expect(text('score')).toBe(score);
    expect(text('remaining')).toBe(remaining);
    expect(text('praise') ?? null).toBe(praise);
    // Même présentation pour tous, « 180 ! » et « Bust ! » compris.
    expect(overlay()!.className).toBe('volley-message');
    expect(overlay()!.style.cssText).toBe(`--color: ${PLAYER_COLORS[0]};`);
  });

  it.each(PLAYER_COLORS.map((color) => [color]))('à la couleur reçue : %s', (color) => {
    show({ color });
    expect(overlay()!.style.getPropertyValue('--color')).toBe(color);
  });

  it('disparaît seul au bout de 2 secondes', () => {
    expect(VOLLEY_MESSAGE_MS).toBe(2000);
    show();
    vi.advanceTimersByTime(1999);
    expect(overlay()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(overlay()).toBeNull();
  });

  it('se ferme au clic et avec Échap, pas avec une autre touche', () => {
    show();
    overlay()!.click();
    expect(overlay()).toBeNull();
    show();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    expect(overlay()).not.toBeNull();
    pressEscape();
    expect(overlay()).toBeNull();
  });

  it('fermeture appelable plusieurs fois', () => {
    const close = show();
    close();
    expect(overlay()).toBeNull();
    show({ name: 'Tom' });
    expect(() => close()).not.toThrow();
    expect(text('name')).toBe('Tom');
  });

  it('annonce vidée à la fermeture, sans effacer celle d’un message plus récent', () => {
    const close = show();
    close();
    expect(status.textContent).toBe('');
    show({ name: 'Tom' });
    close();
    expect(status.textContent).toBe('Tom, Bravo !, 100, reste 401');
    vi.advanceTimersByTime(VOLLEY_MESSAGE_MS);
    expect(status.textContent).toBe('');
  });

  it('ne prend pas le focus', () => {
    trigger.focus();
    const close = show();
    expect(document.activeElement).toBe(trigger);
    close();
    expect(document.activeElement).toBe(trigger);
  });

  it('doigt posé avant la fin du délai : le message attend le clic du relâchement', () => {
    show();
    vi.advanceTimersByTime(1950);
    pointer('pointerdown');
    vi.advanceTimersByTime(500);
    expect(overlay()).not.toBeNull();
    pressEscape();
    expect(overlay()).not.toBeNull();
    pointer('pointerup');
    expect(overlay()).not.toBeNull();
    overlay()!.click();
    expect(overlay()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['pointerup', 'pointercancel'])('%s sans clic (appui long, geste) : le message se ferme quand même', (end) => {
    show();
    pointer('pointerdown');
    vi.advanceTimersByTime(3000);
    expect(overlay()).not.toBeNull();
    // Relâchement hors du message (souris sortie de la fenêtre).
    pointer(end, document);
    vi.advanceTimersByTime(500);
    expect(overlay()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('deux doigts : attend que les deux soient levés', () => {
    show();
    pointer('pointerdown', overlay()!, 1);
    pointer('pointerdown', overlay()!, 2);
    pointer('pointerup', overlay()!, 1);
    vi.advanceTimersByTime(3000);
    expect(overlay()).not.toBeNull();
    pointer('pointerup', overlay()!, 2);
    vi.advanceTimersByTime(500);
    expect(overlay()).toBeNull();
  });

  it.each([
    ['sans doigt posé', false, 0],
    ['doigt posé', true, 0],
    ['doigt gardé posé après le délai', true, 3000],
  ])('écran vidé pendant le message, %s : minuterie et écoutes retirées', (_, pressed, heldMs) => {
    const added = vi.spyOn(document, 'addEventListener');
    const removed = vi.spyOn(document, 'removeEventListener');
    show();
    if (pressed) pointer('pointerdown');
    vi.advanceTimersByTime(heldMs);
    expect(overlay()).not.toBeNull();
    parent.replaceChildren();
    vi.advanceTimersByTime(VOLLEY_MESSAGE_MS);
    expect(vi.getTimerCount()).toBe(0);
    expect(added.mock.calls.map(([type]) => type)).toContain('keydown');
    for (const [type, listener] of added.mock.calls) expect(removed).toHaveBeenCalledWith(type, listener);
    expect(() => pressEscape()).not.toThrow();
  });

  describe('avec CloseWatcher', () => {
    /** Ce que Retour fait sur l'écran, sous le message. */
    const below = vi.fn();

    beforeEach(() => {
      clearBack();
      installCloseWatcher();
      below.mockClear();
      onBack(below);
    });

    afterEach(() => {
      clearBack();
      vi.unstubAllGlobals();
    });

    it.each([
      ['Retour', pressBack],
      ['Échap', pressEscapeKey],
    ])('%s ferme le message seulement ; doigt posé, ne fait rien', (_, press) => {
      show();
      press();
      expect(overlay()).toBeNull();
      show();
      pointer('pointerdown');
      press();
      press();
      expect(overlay()).not.toBeNull();
      expect(below).not.toHaveBeenCalled();
      pointer('pointerup');
      overlay()!.click();
      press();
      expect(below).toHaveBeenCalledTimes(1);
    });

    it('Échap avec une fenêtre par-dessus (ouverte au clavier) : la fenêtre seule se ferme', () => {
      show();
      openDialog({ title: 'Quitter', actions: [{ label: 'Oui', onSelect: vi.fn() }] });
      pressEscapeKey();
      expect(document.querySelector('.dialog')).toBeNull();
      expect(overlay()).not.toBeNull();
      pressEscapeKey();
      expect(overlay()).toBeNull();
      expect(below).not.toHaveBeenCalled();
    });
  });
});
