import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearBack, onBack } from '../../src/ui/back';
import { openDialog } from '../../src/ui/dialog';
import { installCloseWatcher, pressBack, pressEscapeKey } from './fake-close-watcher';

let trigger: HTMLButtonElement;

beforeEach(() => {
  document.body.innerHTML = '<main id="app"><button type="button" id="trigger">ouvrir</button></main>';
  trigger = document.querySelector<HTMLButtonElement>('#trigger')!;
  trigger.focus();
});

function overlay(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.dialog');
}

/** Ouvre une fenêtre à deux boutons : « Non » (principal) et « Oui » (danger). */
function openSample(onNo = vi.fn(), onYes = vi.fn()) {
  const close = openDialog({
    title: 'Vraiment ?',
    message: 'Explication',
    actions: [
      { label: 'Non', kind: 'primary', id: 'no', onSelect: onNo },
      { label: 'Oui', kind: 'danger', id: 'yes', onSelect: onYes },
    ],
  });
  return close;
}

function pressEscape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

describe('fenêtre de confirmation', () => {
  it('s’affiche en fenêtre modale titrée, avec le focus sur le bouton principal', () => {
    openSample();
    const dialog = overlay()!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    const title = document.getElementById(dialog.getAttribute('aria-labelledby')!);
    expect(title?.textContent).toBe('Vraiment ?');
    expect(dialog.textContent).toContain('Explication');
    const buttons = [...dialog.querySelectorAll('button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['Non', 'Oui']);
    expect(buttons[0].classList.contains('primary')).toBe(true);
    expect(buttons[1].classList.contains('danger')).toBe(true);
    expect(document.activeElement).toBe(buttons[0]);
  });

  it('appelle l’action choisie avec son bouton, sans se fermer d’elle-même', () => {
    const onYes = vi.fn();
    openSample(vi.fn(), onYes);
    document.querySelector<HTMLButtonElement>('#yes')!.click();
    expect(onYes).toHaveBeenCalledWith(document.querySelector('#yes'));
    expect(overlay()).not.toBeNull();
  });

  it('se ferme par la fonction renvoyée et rend le focus au déclencheur', () => {
    const close = openSample();
    close();
    expect(overlay()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(() => close()).not.toThrow();
  });

  it('se ferme avec Échap, une seule fois', () => {
    const close = openSample();
    pressEscape();
    expect(overlay()).toBeNull();
    expect(document.activeElement).toBe(trigger);
    // Une fois fermée, Échap n'a plus d'effet sur elle.
    openSample();
    close();
    expect(overlay()).not.toBeNull();
  });

  it('se ferme par un toucher sur le fond, pas sur la carte', () => {
    openSample();
    const panel = overlay()!.querySelector<HTMLElement>('.dialog-panel')!;
    panel.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    panel.click();
    expect(overlay()).not.toBeNull();

    overlay()!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    overlay()!.click();
    expect(overlay()).toBeNull();
  });

  it('place le contenu libre entre le message et les boutons', () => {
    const content = document.createElement('input');
    openDialog({ title: 'Code', message: 'Explication', content, actions: [{ label: 'Oui', onSelect: vi.fn() }] });
    const panel = overlay()!.querySelector('.dialog-panel')!;
    expect(content.parentElement).toBe(panel);
    expect(content.previousElementSibling?.className).toBe('dialog-message');
    expect(content.nextElementSibling?.className).toBe('actions');
  });

  it('ignore un clic sur le fond qui n’a pas commencé sur le fond (fin d’appui long)', () => {
    openSample();
    overlay()!.click();
    expect(overlay()).not.toBeNull();
  });

  it('Échap ou Retour ne ferment qu’elle, un seul effet par appui', () => {
    installCloseWatcher();
    try {
      const below = vi.fn();
      onBack(below);
      openSample();
      pressEscapeKey();
      expect(overlay()).toBeNull();
      expect(below).not.toHaveBeenCalled();
      openSample();
      pressBack();
      expect(overlay()).toBeNull();
      expect(document.activeElement).toBe(trigger);
      expect(below).not.toHaveBeenCalled();
      pressEscapeKey();
      expect(below).toHaveBeenCalledTimes(1);
    } finally {
      clearBack();
      vi.unstubAllGlobals();
    }
  });
});
