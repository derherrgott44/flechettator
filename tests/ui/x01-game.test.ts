import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '../../src/i18n/fr';
import { loadGame, saveX01Game } from '../../src/storage';
import type { X01Settings, X01State } from '../../src/x01/types';
import { formatAverage, onX01Victory, type X01VictoryContext } from '../../src/ui/x01-game';
import { navigate } from '../../src/ui/router';

let app: HTMLElement;

const V: X01Settings = { start: 501, doubleIn: false, doubleOut: true, input: 'volley' };

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
});

afterEach(() => {
  onX01Victory(null);
  vi.restoreAllMocks();
  delete (navigator as { vibrate?: unknown }).vibrate;
});

/** Sauvegarde une partie X01 Léa / Tom avec `settings` puis affiche l'écran de partie. */
function start(settings: X01Settings): void {
  saveX01Game({ players: ['Léa', 'Tom'], settings, log: [] });
  navigate('game');
}

function key(k: string): HTMLButtonElement {
  const el = app.querySelector<HTMLButtonElement>(`button.key[data-key="${k}"]`);
  if (!el) throw new Error(`touche introuvable : ${k}`);
  return el;
}

function submit(): HTMLButtonElement {
  return app.querySelector<HTMLButtonElement>('button.volley-submit')!;
}

/** Tape les chiffres de `digits` sur le pavé sans valider. */
function press(digits: string): void {
  for (const d of digits) key(d).click();
}

/** Tape `digits` puis valide la volée. */
function type(digits: string): void {
  press(digits);
  submit().click();
}

function row(player: number): HTMLElement {
  return app.querySelector<HTMLElement>(`li.x01-player[data-player="${player}"]`)!;
}

function remaining(): string[] {
  return [...app.querySelectorAll('.x01-remaining')].map((el) => el.textContent ?? '');
}

function savedLog() {
  const saved = loadGame();
  if (saved.status !== 'ok') throw new Error('aucune partie sauvegardée');
  return saved.game.log;
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.dialog');
}

function dialogButton(label: string): HTMLButtonElement {
  const el = [...document.querySelectorAll<HTMLButtonElement>('.dialog button')].find(
    (b) => b.textContent === label,
  );
  if (!el) throw new Error(`bouton introuvable : ${label}`);
  return el;
}

function click(id: string): void {
  app.querySelector<HTMLButtonElement>(`#${id}`)!.click();
}

function mockVibrate() {
  const vibrate = vi.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  return vibrate;
}

describe('écran de partie X01', () => {
  it('affiche les scores, le joueur actif et les règles actives', () => {
    start(V);
    expect(app.querySelector('section.screen.x01')).not.toBeNull();
    expect(remaining()).toEqual(['501', '501']);
    expect(row(0).classList.contains('active')).toBe(true);
    expect(row(0).textContent).toContain('▶');
    expect(row(1).classList.contains('active')).toBe(false);
    expect(row(1).textContent).not.toContain('▶');
    expect(row(0).querySelector('.x01-name')?.textContent).toBe('Léa');
    expect(row(0).querySelector('.x01-average')?.textContent).toBe('–');
    expect(app.querySelector('p.x01-rules')?.textContent).toBe('Sortie double');
    start({ ...V, doubleOut: false });
    expect(app.querySelector('p.x01-rules')).toBeNull();
    start({ ...V, doubleIn: true });
    expect(app.querySelector('p.x01-rules')?.textContent).toBe('Entrée double · Sortie double');
  });

  it('une volée validée fait baisser le score, passe la main et met à jour la moyenne', () => {
    const vibrate = mockVibrate();
    start(V);
    type('100');
    expect(remaining()).toEqual(['401', '501']);
    expect(row(0).querySelector('.x01-average')?.textContent).toBe('100,0');
    expect(row(1).classList.contains('active')).toBe(true);
    expect(row(0).classList.contains('active')).toBe(false);
    expect(savedLog()).toEqual([{ kind: 'volley', total: 100 }]);
    expect(app.querySelector('output.volley-display')?.textContent).toBe('');
    expect(row(0).className).toMatch(/flash/);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('Valider refusé pour un total impossible ou > 180', () => {
    start(V);
    expect(submit().disabled).toBe(true);
    press('179');
    expect(app.querySelector('output.volley-display')?.textContent).toBe('179');
    expect(submit().disabled).toBe(true);
    key('back').click();
    press('7');
    expect(app.querySelector('output.volley-display')?.textContent).toBe('177');
    expect(submit().disabled).toBe(false);
    key('back').click();
    key('back').click();
    key('back').click();
    press('181');
    expect(submit().disabled).toBe(true);
    press('5');
    expect(app.querySelector('output.volley-display')?.textContent).toBe('181');
    submit().click();
    expect(savedLog()).toEqual([]);
  });

  it('bust : score inchangé, « Bust ! » affiché, main au suivant', () => {
    const vibrate = mockVibrate();
    start({ ...V, start: 50 });
    type('60');
    expect(remaining()).toEqual(['50', '50']);
    const bust = row(0).querySelector<HTMLElement>('.x01-bust')!;
    expect(bust.textContent).toBe(fr.bust);
    expect(bust.hidden).toBe(false);
    expect(row(1).querySelector<HTMLElement>('.x01-bust')!.hidden).toBe(true);
    expect(row(1).classList.contains('active')).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(200);
  });

  it('« Bust ! » disparaît après un instant', () => {
    vi.useFakeTimers();
    try {
      start({ ...V, start: 50 });
      type('60');
      expect(row(0).querySelector<HTMLElement>('.x01-bust')!.hidden).toBe(false);
      vi.advanceTimersByTime(1100);
      expect(row(0).querySelector<HTMLElement>('.x01-bust')!.hidden).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fini sur un double : Oui gagne, Non est un bust, fermer ne fait rien', () => {
    const spy = vi.fn<(state: X01State, context: X01VictoryContext, live: boolean) => void>();
    start({ ...V, start: 100 });
    onX01Victory(spy);
    type('100');
    expect(dialog()?.textContent).toContain(fr.doubleFinishTitle);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(dialog()).toBeNull();
    expect(savedLog()).toEqual([]);
    expect(app.querySelector('output.volley-display')?.textContent).toBe('100');

    submit().click();
    dialogButton(fr.no).click();
    expect(dialog()).toBeNull();
    expect(savedLog()).toEqual([{ kind: 'volley', total: 100, doubleFinish: false }]);
    expect(remaining()[0]).toBe('100');
    expect(row(1).classList.contains('active')).toBe(true);
    expect(spy).not.toHaveBeenCalled();

    click('undo');
    expect(row(0).classList.contains('active')).toBe(true);
    type('100');
    dialogButton(fr.yes).click();
    expect(savedLog()).toEqual([{ kind: 'volley', total: 100, doubleFinish: true }]);
    expect(spy).toHaveBeenCalledTimes(1);
    const [state, context, live] = spy.mock.calls[0];
    expect(state.winner).toBe(0);
    expect(live).toBe(true);
    expect(context.players).toEqual(['Léa', 'Tom']);
    expect(context.settings).toEqual({ ...V, start: 100 });
    expect(context.screen.classList.contains('x01')).toBe(true);
  });

  it('en sortie simple, une volée qui amène à zéro gagne sans question', () => {
    const spy = vi.fn();
    start({ ...V, start: 60, doubleOut: false });
    onX01Victory(spy);
    type('60');
    expect(dialog()).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].winner).toBe(0);
  });

  it('corriger après un bust rend la main au joueur et son score', () => {
    start({ ...V, start: 50 });
    type('60');
    click('undo');
    expect(row(0).classList.contains('active')).toBe(true);
    expect(remaining()).toEqual(['50', '50']);
    expect(savedLog()).toEqual([]);
    expect(row(0).querySelector<HTMLElement>('.x01-bust')!.hidden).toBe(true);
    click('redo');
    expect(row(1).classList.contains('active')).toBe(true);
    expect(savedLog()).toEqual([{ kind: 'volley', total: 60 }]);
  });

  it('Corriger / Rétablir : boutons, pile vidée par une nouvelle volée', () => {
    start(V);
    const ids = [...app.querySelectorAll('.game-actions button')].map((b) => b.id);
    expect(ids).toEqual(['undo', 'redo', 'quit']);
    const undo = app.querySelector<HTMLButtonElement>('#undo')!;
    const redo = app.querySelector<HTMLButtonElement>('#redo')!;
    expect(undo.disabled).toBe(true);
    expect(redo.disabled).toBe(true);
    type('60');
    type('45');
    expect(undo.disabled).toBe(false);
    undo.click();
    expect(remaining()).toEqual(['441', '501']);
    expect(row(1).classList.contains('active')).toBe(true);
    expect(row(1).className).toMatch(/flash/);
    expect(redo.disabled).toBe(false);
    type('20');
    expect(redo.disabled).toBe(true);
    expect(savedLog()).toEqual([
      { kind: 'volley', total: 60 },
      { kind: 'volley', total: 20 },
    ]);
  });

  it('« Quitter » ouvre la fenêtre de la partie', () => {
    start(V);
    click('quit');
    expect(dialog()?.textContent).toContain(fr.quitTitle);
  });

  it('entrée double : aide affichée tant que le joueur n’est pas ouvert', () => {
    start({ ...V, doubleIn: true });
    const hint = app.querySelector<HTMLElement>('.volley-hint')!;
    expect(hint.textContent).toBe(fr.countFromDouble);
    expect(hint.hidden).toBe(false);
    expect(row(0).querySelector('.x01-pending')?.textContent).toBe(fr.notOpened);
    expect(row(1).querySelector('.x01-pending')).not.toBeNull();
    type('0');
    expect(row(0).querySelector('.x01-pending')).not.toBeNull();
    expect(hint.hidden).toBe(false);
    type('40');
    expect(row(1).querySelector('.x01-pending')).toBeNull();
    expect(remaining()).toEqual(['501', '461']);
  });

  it('sans entrée double, ni aide ni mention « pas encore ouvert »', () => {
    start(V);
    expect(app.querySelector<HTMLElement>('.volley-hint')?.hidden ?? true).toBe(true);
    expect(app.querySelector('.x01-pending')).toBeNull();
  });

  it('reprise : rouvre l’écran gagné et prévient la victoire sans confettis (live false)', () => {
    const spy = vi.fn();
    saveX01Game({
      players: ['Léa', 'Tom'],
      settings: { ...V, start: 60, doubleOut: false },
      log: [{ kind: 'volley', total: 60 }],
    });
    onX01Victory(spy);
    navigate('game');
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].winner).toBe(0);
    expect(spy.mock.calls[0][2]).toBe(false);
  });

  it('en saisie par fléchette, le tableau et les boutons s’affichent', () => {
    start({ ...V, input: 'dart' });
    expect(remaining()).toEqual(['501', '501']);
    expect(app.querySelector('#undo')).not.toBeNull();
    expect(app.querySelector('p.x01-rules')?.textContent).toBe('Sortie double');
  });
});

describe('formatAverage', () => {
  it('donne « – » avant la première volée, sinon une décimale avec virgule', () => {
    expect(formatAverage({ remaining: 501, opened: true, points: 0, volleys: 0 })).toBe('–');
    expect(formatAverage({ remaining: 321, opened: true, points: 180, volleys: 3 })).toBe('60,0');
    expect(formatAverage({ remaining: 401, opened: true, points: 100, volleys: 3 })).toBe('33,3');
  });
});
