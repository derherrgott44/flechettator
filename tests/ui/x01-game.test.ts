import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '../../src/i18n/fr';
import { loadGame, loadX01Preferences, saveX01Game, saveX01Preferences } from '../../src/storage';
import type { X01Input, X01Settings, X01State } from '../../src/x01/types';
import { PLAYER_COLORS } from '../../src/ui/player-colors';
import { formatAverage, onX01Victory, type X01VictoryContext } from '../../src/ui/x01-game';
import { navigate } from '../../src/ui/router';
import { VOLLEY_MESSAGE_MS } from '../../src/ui/volley-effects';

let app: HTMLElement;

const V: X01Settings = { start: 501, doubleIn: false, doubleOut: true };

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

/**
 * Sauvegarde une partie X01 Léa / Tom avec `settings`, mémorise `input` comme
 * dernier mode de saisie utilisé puis affiche l'écran de partie.
 */
function start(settings: X01Settings, input: X01Input = 'volley'): void {
  saveX01Preferences({ ...loadX01Preferences(), input });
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

/** Messages de fin de volée affichés (un au plus attendu). */
function messages(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('.volley-message')];
}

/** Textes du message affiché : nom, score, reste ; `null` sans message. */
function message(): (string | null | undefined)[] | null {
  const shown = messages();
  expect(shown.length).toBeLessThanOrEqual(1);
  if (shown.length === 0) return null;
  return ['name', 'score', 'remaining'].map((c) => shown[0].querySelector(`.volley-message-${c}`)?.textContent);
}

/** Dernière volée affichée sur la ligne de `player`, `null` sans affichage. */
function lastVolley(player: number): string | null {
  return row(player).querySelector('.x01-name-box .x01-last-volley')?.textContent ?? null;
}

function endVolley(): void {
  app.querySelector<HTMLButtonElement>('button.end-volley')!.click();
}

function escape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
}

function mockVibrate() {
  const vibrate = vi.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  return vibrate;
}

/** Lance une partie à `count` joueurs (noms J1, J2…). */
function startCount(count: number): void {
  saveX01Game({ players: Array.from({ length: count }, (_, i) => `J${i + 1}`), settings: V, log: [] });
  navigate('game');
}

describe('écran de partie X01, 1 à 6 joueurs', () => {
  /** Tailles de police des noms (px), dans l'ordre de jeu. */
  const nameSizes = (): string[] =>
    [...app.querySelectorAll<HTMLElement>('.x01-name')].map((el) => el.style.fontSize);

  /** Mise en page simulée : un nom a moins de place sur la ligne du joueur actif (15 px) que sur les autres (18 px). */
  const fakeWidths = (): void => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.closest('.active') ? 15 : 18;
    });
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockImplementation(function (this: Element) {
      return parseInt((this as HTMLElement).style.fontSize, 10);
    });
  };

  it('indique le nombre de joueurs sur le tableau', () => {
    startCount(6);
    expect(app.querySelector('.x01-board')!.classList).toContain('count-6');
    startCount(4);
    expect(app.querySelector('.x01-board')!.classList).toContain('count-4');
  });

  it('à 5 et 6 joueurs, réajuste les noms quand la main passe, et quand elle revient par « Corriger »', () => {
    fakeWidths();
    startCount(6);
    expect(nameSizes()).toEqual(['15px', '18px', '18px', '18px', '18px', '18px']);
    type('60');
    expect(nameSizes()).toEqual(['18px', '15px', '18px', '18px', '18px', '18px']);
    click('undo');
    expect(nameSizes()).toEqual(['15px', '18px', '18px', '18px', '18px', '18px']);
  });

  it('à 4 joueurs, les noms gardent leur taille quand la main passe', () => {
    fakeWidths();
    startCount(4);
    type('60');
    expect(nameSizes()).toEqual(['15px', '18px', '18px', '18px']);
  });
});

describe('écran de partie X01', () => {
  it('pavé par volée : chiffres en ordre croissant, « Fléchettes » dans la grille au-dessus du 3', () => {
    start(V);
    const keys = [...app.querySelectorAll<HTMLButtonElement>('.volley-keys button.key')].map((b) => b.dataset.key);
    expect(keys).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0']);
    // La ligne du total et la touche « Fléchettes » partagent la grille des touches (3 colonnes) :
    // la touche occupe la 3e colonne, comme le 3 juste en dessous.
    const head = app.querySelector('.volley-pad .volley-head')!;
    expect(head.lastElementChild?.matches('button.mode-switch[data-input="dart"]')).toBe(true);
  });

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
    // Sans option active, pas de ligne du haut.
    expect(app.querySelector('p.x01-rules')).toBeNull();
    expect(app.querySelector('section.x01')?.firstElementChild?.matches('ol.x01-board')).toBe(true);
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
    expect(message()).toEqual(['Léa', fr.bust, 'reste 50']);
    expect(lastVolley(0)).toBe('dern. volée Bust');
    expect(lastVolley(1)).toBeNull();
    expect(app.querySelector('.x01-bust')).toBeNull();
    expect(row(1).classList.contains('active')).toBe(true);
    expect(vibrate).toHaveBeenCalledWith(200);
  });

  it('« Bust ! » disparaît après un instant', () => {
    vi.useFakeTimers();
    try {
      start({ ...V, start: 50 });
      type('60');
      expect(message()?.[1]).toBe(fr.bust);
      vi.advanceTimersByTime(2100);
      expect(message()).toBeNull();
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
    expect(message()).toEqual(['Léa', fr.bust, 'reste 100']);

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
    expect(message()).toBeNull();
    expect(lastVolley(0)).toBeNull();
    click('redo');
    expect(row(1).classList.contains('active')).toBe(true);
    expect(savedLog()).toEqual([{ kind: 'volley', total: 60 }]);
  });

  it('Corriger / Rétablir : boutons, pile vidée par une nouvelle volée', () => {
    start(V);
    const ids = [...app.querySelectorAll('.game-actions button')].map((b) => b.id);
    expect(ids).toEqual(['undo', 'redo', 'quit', 'rules']);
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
    start(V, 'dart');
    expect(remaining()).toEqual(['501', '501']);
    expect(app.querySelector('#undo')).not.toBeNull();
    expect(app.querySelector('p.x01-rules')?.textContent).toBe('Sortie double');
  });
});

const D: X01Settings = V;

function segment(s: string): HTMLButtonElement {
  const el = app.querySelector<HTMLButtonElement>(`button.segment[data-segment="${s}"]`);
  if (!el) throw new Error(`numéro introuvable : ${s}`);
  return el;
}

function modifier(m: 2 | 3): HTMLButtonElement {
  return app.querySelector<HTMLButtonElement>(`button.modifier[data-multiplier="${m}"]`)!;
}

function darts(player: number): string | null | undefined {
  return row(player).querySelector('.x01-darts')?.textContent;
}

describe('écran de partie X01, saisie par fléchette', () => {
  it('affiche le pavé de segments à la place du pavé numérique', () => {
    start(D, 'dart');
    expect(app.querySelector<HTMLElement>('.volley-pad')!.hidden).toBe(true);
    expect(app.querySelector<HTMLElement>('.dart-pad')!.hidden).toBe(false);
    const segments = [...app.querySelectorAll<HTMLButtonElement>('button.segment')].map((b) => b.dataset.segment);
    expect(segments).toEqual([...Array.from({ length: 20 }, (_, i) => String(i + 1)), '0', '25', '50']);
    expect(modifier(2).textContent).toBe(fr.double);
    expect(modifier(3).textContent).toBe(fr.triple);
    expect(app.querySelector('button.end-volley')?.textContent).toBe(fr.endVolley);
    expect(darts(0)).toBe('– · – · –');
    expect(row(0).querySelector('.x01-projected')?.textContent).toBe('501');
    expect(row(1).querySelector('.x01-darts')).toBeNull();
    expect(row(1).querySelector('.x01-projected')).toBeNull();
  });

  it('modificateur Triple puis 20 enregistre un T20 et se désactive', () => {
    const vibrate = mockVibrate();
    start(D, 'dart');
    modifier(3).click();
    expect(modifier(3).getAttribute('aria-pressed')).toBe('true');
    expect(modifier(2).getAttribute('aria-pressed')).toBe('false');
    segment('20').click();
    expect(savedLog()).toEqual([{ kind: 'dart', segment: 20, multiplier: 3 }]);
    expect(modifier(3).getAttribute('aria-pressed')).toBe('false');
    expect(darts(0)).toBe('T20 · – · –');
    expect(row(0).querySelector('.x01-projected')?.textContent).toBe('441');
    expect(remaining()).toEqual(['501', '501']);
    expect(row(0).classList.contains('active')).toBe(true);
    expect(row(0).className).toMatch(/flash/);
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('retoucher le modificateur l’annule ; 25 et 50 l’ignorent', () => {
    start(D, 'dart');
    modifier(2).click();
    expect(modifier(2).getAttribute('aria-pressed')).toBe('true');
    modifier(2).click();
    expect(modifier(2).getAttribute('aria-pressed')).toBe('false');
    modifier(2).click();
    modifier(3).click();
    expect(modifier(2).getAttribute('aria-pressed')).toBe('false');
    expect(modifier(3).getAttribute('aria-pressed')).toBe('true');
    segment('50').click();
    modifier(3).click();
    segment('25').click();
    expect(savedLog()).toEqual([
      { kind: 'dart', segment: 25, multiplier: 2 },
      { kind: 'dart', segment: 25, multiplier: 1 },
    ]);
    expect(darts(0)).toBe('50 · 25 · –');
  });

  it('après 3 fléchettes la main passe', () => {
    start(D, 'dart');
    segment('20').click();
    segment('20').click();
    segment('20').click();
    expect(remaining()).toEqual(['441', '501']);
    expect(row(1).classList.contains('active')).toBe(true);
    expect(darts(1)).toBe('– · – · –');
    expect(row(0).querySelector('.x01-darts')).toBeNull();
    expect(row(0).querySelector('.x01-average')?.textContent).toBe('60,0');
  });

  it('0 : une fléchette ratée, sans modificateur ; la main passe à la 3ᵉ', () => {
    start(D, 'dart');
    segment('20').click();
    modifier(3).click();
    segment('0').click();
    expect(savedLog().at(-1)).toEqual({ kind: 'dart', segment: 0, multiplier: 1 });
    expect(darts(0)).toBe('20 · 0 · –');
    expect(modifier(3).getAttribute('aria-pressed')).toBe('false');
    segment('0').click();
    expect(remaining()).toEqual(['481', '501']);
    expect(row(1).classList.contains('active')).toBe(true);
  });

  it('Fin de volée complète par des ratés', () => {
    start(D, 'dart');
    segment('20').click();
    app.querySelector<HTMLButtonElement>('button.end-volley')!.click();
    expect(savedLog()).toEqual([{ kind: 'dart', segment: 20, multiplier: 1 }, { kind: 'end' }]);
    expect(row(1).classList.contains('active')).toBe(true);
    expect(remaining()).toEqual(['481', '501']);
  });

  it('sortie double : finir sur D20 gagne, sur 20 simple est un bust', () => {
    const vibrate = mockVibrate();
    const spy = vi.fn();
    start({ ...D, start: 40 }, 'dart');
    onX01Victory(spy);
    segment('20').click();
    segment('20').click();
    expect(remaining()).toEqual(['40', '40']);
    expect(message()).toEqual(['Léa', fr.bust, 'reste 40']);
    expect(vibrate).toHaveBeenLastCalledWith(200);
    expect(row(1).classList.contains('active')).toBe(true);
    click('undo');
    click('undo');
    expect(savedLog()).toEqual([]);
    modifier(2).click();
    segment('20').click();
    expect(dialog()).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].winner).toBe(0);
    expect(remaining()[0]).toBe('0');
  });

  it('bust sur la 1re fléchette : score de début de volée, « Bust ! », main au suivant', () => {
    start({ ...D, start: 40 }, 'dart');
    modifier(3).click();
    segment('20').click();
    expect(savedLog()).toEqual([{ kind: 'dart', segment: 20, multiplier: 3 }]);
    expect(remaining()).toEqual(['40', '40']);
    expect(message()).toEqual(['Léa', fr.bust, 'reste 40']);
    expect(row(1).classList.contains('active')).toBe(true);
    expect(row(0).classList.contains('active')).toBe(false);
    expect(darts(1)).toBe('– · – · –');
    expect(row(1).querySelector('.x01-projected')?.textContent).toBe('40');
    expect(row(0).querySelector('.x01-darts')).toBeNull();
  });

  it('bust sur la 2e fléchette : score de début de volée, « Bust ! », main au suivant', () => {
    start({ ...D, start: 40 }, 'dart');
    segment('5').click();
    expect(row(0).querySelector('.x01-projected')?.textContent).toBe('35');
    modifier(3).click();
    segment('20').click();
    expect(savedLog()).toEqual([
      { kind: 'dart', segment: 5, multiplier: 1 },
      { kind: 'dart', segment: 20, multiplier: 3 },
    ]);
    expect(remaining()).toEqual(['40', '40']);
    expect(message()).toEqual(['Léa', fr.bust, 'reste 40']);
    expect(row(1).classList.contains('active')).toBe(true);
    expect(darts(1)).toBe('– · – · –');
    expect(row(1).querySelector('.x01-projected')?.textContent).toBe('40');
  });

  it('après la victoire, « Fin de volée » et les touches sont désactivées', () => {
    start({ ...D, start: 40 }, 'dart');
    modifier(2).click();
    segment('20').click();
    expect(remaining()[0]).toBe('0');
    expect(app.querySelector<HTMLButtonElement>('button.end-volley')!.disabled).toBe(true);
    const segments = [...app.querySelectorAll<HTMLButtonElement>('button.segment')];
    expect(segments).toHaveLength(23);
    expect(segments.every((b) => b.disabled)).toBe(true);
    expect(modifier(2).disabled).toBe(true);
    expect(modifier(3).disabled).toBe(true);
    segment('20').click();
    app.querySelector<HTMLButtonElement>('button.end-volley')!.click();
    expect(savedLog()).toEqual([{ kind: 'dart', segment: 20, multiplier: 2 }]);
  });

  it('entrée double : les fléchettes avant le premier double ne comptent pas', () => {
    start({ ...D, doubleIn: true }, 'dart');
    segment('20').click();
    expect(row(0).querySelector('.x01-projected')?.textContent).toBe('501');
    modifier(2).click();
    segment('10').click();
    segment('5').click();
    expect(remaining()).toEqual(['476', '501']);
    expect(row(0).querySelector('.x01-pending')).toBeNull();
  });

  it('Corriger retire une fléchette à la fois', () => {
    start(D, 'dart');
    modifier(3).click();
    segment('20').click();
    modifier(3).click();
    segment('20').click();
    click('undo');
    expect(savedLog()).toEqual([{ kind: 'dart', segment: 20, multiplier: 3 }]);
    expect(darts(0)).toBe('T20 · – · –');
    expect(row(0).querySelector('.x01-projected')?.textContent).toBe('441');
    expect(remaining()).toEqual(['501', '501']);
  });

  it('Corriger et Rétablir désactivent le modificateur', () => {
    start(D, 'dart');
    segment('20').click();
    modifier(3).click();
    click('undo');
    expect(modifier(3).getAttribute('aria-pressed')).toBe('false');
    modifier(2).click();
    click('redo');
    expect(modifier(2).getAttribute('aria-pressed')).toBe('false');
    expect(savedLog()).toEqual([{ kind: 'dart', segment: 20, multiplier: 1 }]);
  });

  it('Corriger après un changement de main rend la main au joueur précédent', () => {
    start(D, 'dart');
    segment('20').click();
    segment('20').click();
    segment('20').click();
    click('undo');
    expect(row(0).classList.contains('active')).toBe(true);
    expect(darts(0)).toBe('20 · 20 · –');
    expect(row(0).querySelector('.x01-projected')?.textContent).toBe('461');
    expect(remaining()).toEqual(['501', '501']);
  });
});

/** Touche de changement de saisie qui passe au mode `input` (dans le pavé de l'autre mode). */
function modeButton(input: X01Input): HTMLButtonElement {
  const el = app.querySelector<HTMLButtonElement>(`button.mode-switch[data-input="${input}"]`);
  if (!el) throw new Error(`touche de changement de saisie introuvable : ${input}`);
  return el;
}

/** Mode de saisie affiché : pavé visible, qui porte la touche vers l'autre mode. */
function shownMode(): X01Input {
  const volleyPad = app.querySelector<HTMLElement>('.volley-pad')!;
  const dartPad = app.querySelector<HTMLElement>('.dart-pad')!;
  expect(volleyPad.hidden).not.toBe(dartPad.hidden);
  const shown = volleyPad.hidden ? 'dart' : 'volley';
  const visiblePad = shown === 'volley' ? volleyPad : dartPad;
  expect(visiblePad.querySelector<HTMLButtonElement>('button.mode-switch')?.dataset.input).toBe(
    shown === 'volley' ? 'dart' : 'volley',
  );
  return shown;
}

describe('écran de partie X01, touche de changement de saisie', () => {
  it('dans chaque pavé, mode initial = dernier mode utilisé, plus de sélecteur en haut', () => {
    start(V);
    expect(app.querySelector('.x01-top')).toBeNull();
    expect(app.querySelector('.x01-modes, button.x01-mode')).toBeNull();
    expect(app.querySelector('section.x01')?.firstElementChild?.matches('p.x01-rules')).toBe(true);
    // Pavé fléchettes : 3e touche de la ligne « Double · Triple ».
    const toVolley = modeButton('volley');
    expect(toVolley.parentElement?.matches('.dart-pad .dart-modifiers')).toBe(true);
    expect([...toVolley.parentElement!.children].indexOf(toVolley)).toBe(2);
    expect(toVolley.textContent).toBe(fr.switchToVolley);
    expect(toVolley.querySelector('svg.icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(toVolley.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(toVolley.getAttribute('aria-label')).toBe(fr.switchToVolleyLabel);
    expect(fr.switchToVolley).toBe('Volée');
    expect(fr.switchToVolleyLabel).toBe('Passer à la saisie par volée');
    // Pavé volée : à droite de la ligne « Volée : [total] ».
    const toDart = modeButton('dart');
    expect(toDart.closest('.volley-pad')).not.toBeNull();
    expect(toDart.previousElementSibling?.matches('p.volley-line')).toBe(true);
    expect(toDart.textContent).toBe(fr.switchToDart);
    expect(toDart.querySelector('svg.icon')?.getAttribute('aria-hidden')).toBe('true');
    expect(toDart.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(toDart.getAttribute('aria-label')).toBe(fr.switchToDartLabel);
    expect(fr.switchToDart).toBe('Fléchettes');
    expect(fr.switchToDartLabel).toBe('Passer à la saisie fléchette par fléchette');
    expect(app.querySelectorAll('button.mode-switch')).toHaveLength(2);
    expect(shownMode()).toBe('volley');
    start(V, 'dart');
    expect(shownMode()).toBe('dart');
    expect(darts(0)).toBe('– · – · –');
  });

  it('bascule : pavé changé, préférence mise à jour, journal et Rétablir inchangés', () => {
    start(V);
    type('60');
    click('undo');
    press('45');
    modeButton('dart').click();
    expect(shownMode()).toBe('dart');
    expect(loadX01Preferences().input).toBe('dart');
    expect(savedLog()).toEqual([]);
    expect(app.querySelector<HTMLButtonElement>('#redo')!.disabled).toBe(false);
    expect(darts(0)).toBe('– · – · –');
    modifier(3).click();
    modeButton('volley').click();
    expect(shownMode()).toBe('volley');
    expect(loadX01Preferences().input).toBe('volley');
    // Le total en cours de frappe est vidé, le modificateur remis à simple.
    expect(app.querySelector('output.volley-display')?.textContent).toBe('');
    expect(modifier(3).getAttribute('aria-pressed')).toBe('false');
    expect(row(0).querySelector('.x01-darts')).toBeNull();
    expect(row(0).querySelector('.x01-projected')).toBeNull();
    click('redo');
    expect(savedLog()).toEqual([{ kind: 'volley', total: 60 }]);
    // Retoucher le mode affiché ne change rien.
    modeButton('volley').click();
    expect(shownMode()).toBe('volley');
  });

  it('désactivé dès la 1re fléchette, réactivé à la fin de la volée ou si on la corrige', () => {
    start(V, 'dart');
    const modes = () => [modeButton('volley').disabled, modeButton('dart').disabled];
    expect(modes()).toEqual([false, false]);
    segment('20').click();
    expect(modes()).toEqual([true, true]);
    // Toucher Double / Triple ne la réactive pas.
    modifier(2).click();
    expect(modes()).toEqual([true, true]);
    modifier(2).click();
    modeButton('volley').click();
    expect(shownMode()).toBe('dart');
    click('undo');
    expect(modes()).toEqual([false, false]);
    segment('20').click();
    segment('20').click();
    app.querySelector<HTMLButtonElement>('button.end-volley')!.click();
    expect(modes()).toEqual([false, false]);
  });

  it('partie mixte jusqu’à la victoire, touche désactivée ensuite', () => {
    const spy = vi.fn();
    start({ ...V, start: 100 });
    onX01Victory(spy);
    type('60');
    modeButton('dart').click();
    segment('20').click();
    app.querySelector<HTMLButtonElement>('button.end-volley')!.click();
    expect(remaining()).toEqual(['40', '80']);
    modeButton('volley').click();
    type('0');
    type('20');
    modeButton('dart').click();
    modifier(2).click();
    segment('20').click();
    expect(savedLog()).toEqual([
      { kind: 'volley', total: 60 },
      { kind: 'dart', segment: 20, multiplier: 1 },
      { kind: 'end' },
      { kind: 'volley', total: 0 },
      { kind: 'volley', total: 20 },
      { kind: 'dart', segment: 20, multiplier: 2 },
    ]);
    expect(remaining()).toEqual(['0', '60']);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0].winner).toBe(0);
    expect(modeButton('volley').disabled).toBe(true);
    expect(modeButton('dart').disabled).toBe(true);
  });

  it('Corriger une volée par total en mode fléchettes : état recalculé, touche utilisable', () => {
    start(V);
    type('60');
    modeButton('dart').click();
    click('undo');
    expect(shownMode()).toBe('dart');
    expect(row(0).classList.contains('active')).toBe(true);
    expect(darts(0)).toBe('– · – · –');
    expect(row(0).querySelector('.x01-projected')?.textContent).toBe('501');
    expect(modeButton('volley').disabled).toBe(false);
  });

  it('Corriger qui rouvre une volée commencée par fléchette repasse en mode fléchettes, sans le mémoriser', () => {
    start(V, 'dart');
    segment('20').click();
    segment('20').click();
    segment('20').click();
    modeButton('volley').click();
    expect(loadX01Preferences().input).toBe('volley');
    click('undo');
    expect(shownMode()).toBe('dart');
    // Seul un geste sur la touche mémorise le mode.
    expect(loadX01Preferences().input).toBe('volley');
    expect(darts(0)).toBe('20 · 20 · –');
    expect(modeButton('volley').disabled).toBe(true);
  });

  it('reprise d’une volée commencée par fléchette : pavé des fléchettes même si le dernier mode était la volée', () => {
    saveX01Preferences({ ...loadX01Preferences(), input: 'volley' });
    saveX01Game({ players: ['Léa', 'Tom'], settings: V, log: [{ kind: 'dart', segment: 20, multiplier: 1 }] });
    navigate('game');
    expect(shownMode()).toBe('dart');
    expect(darts(0)).toBe('20 · – · –');
    expect(loadX01Preferences().input).toBe('volley');
  });
});

/** Finishes proposés sur la ligne de `player`, dans l'ordre d'affichage. */
function finishes(player: number): string[] {
  return [...row(player).querySelectorAll('.x01-finish')].map((el) => el.textContent ?? '');
}

/** Saisit une fléchette sur le pavé, avec le modificateur `m` (double, triple) s'il est donné. */
function throwDart(s: string, m?: 2 | 3): void {
  if (m) modifier(m).click();
  segment(s).click();
}

/** Vérifie que la moyenne de `player` est à sa place d'origine : dans sa colonne, juste après le score. */
function expectAverageInColumn(player: number): void {
  const average = row(player).querySelector('.x01-average-box')!;
  expect(average.parentElement).toBe(row(player));
  expect(average.previousElementSibling?.className).toBe('x01-remaining');
  expect(average.nextElementSibling).toBeNull();
}

describe('écran de partie X01, suggestions de finish', () => {
  const F: X01Settings = { ...V, start: 81 };
  const FROM_81 = ['T19 D12', 'T15 D18', 'T17 D15'];
  const FROM_62 = ['T10 D16', 'T14 D10', 'T18 D4'];

  it('saisie par volée : 3 choix sur la ligne du joueur actif, moyenne sous son nom', () => {
    start(F);
    expect(finishes(0)).toEqual(FROM_81);
    expect(row(0).classList.contains('has-finish')).toBe(true);
    expect(row(0).querySelector('.x01-remaining')?.nextElementSibling?.className).toBe('x01-finishes');
    expect(row(0).querySelector('.x01-name-box')?.lastElementChild?.className).toBe('x01-average-box');
    expect(finishes(1)).toEqual([]);
    expect(row(1).classList.contains('has-finish')).toBe(false);
    expectAverageInColumn(1);
  });

  it('la main passe : les choix changent de ligne, la moyenne reprend sa colonne', () => {
    start(F);
    type('20');
    expect(finishes(0)).toEqual([]);
    expect(row(0).classList.contains('has-finish')).toBe(false);
    expectAverageInColumn(0);
    expect(finishes(1)).toEqual(FROM_81);
    expect(row(1).classList.contains('has-finish')).toBe(true);
  });

  it('par fléchette : choix recalculés après chaque fléchette, « → reste » gardé avec la moyenne', () => {
    start(F, 'dart');
    expect(finishes(0)).toEqual(FROM_81);
    throwDart('19');
    expect(finishes(0)).toEqual(FROM_62);
    expect(remaining()[0]).toBe('81');
    expect(row(0).querySelector('.x01-name-box .x01-average-box .x01-projected')?.textContent).toBe('62');
    throwDart('10', 3);
    expect(finishes(0)).toEqual(['D16']);
    expect(remaining()[0]).toBe('81');
  });

  it('finish devenu impossible : plus de choix, moyenne et « → reste » de retour dans leur colonne', () => {
    start(F, 'dart');
    throwDart('19');
    throwDart('10');
    expect(finishes(0)).toEqual([]);
    expect(row(0).querySelector('.x01-finishes')).toBeNull();
    expect(row(0).classList.contains('has-finish')).toBe(false);
    expectAverageInColumn(0);
    expect(row(0).querySelector('.x01-average-box .x01-projected')?.textContent).toBe('52');
  });

  it('Corriger / Rétablir : choix recalculés', () => {
    start(F, 'dart');
    throwDart('19');
    click('undo');
    expect(finishes(0)).toEqual(FROM_81);
    click('redo');
    expect(finishes(0)).toEqual(FROM_62);
  });

  it('bust : les choix quittent la ligne du joueur et apparaissent chez le suivant', () => {
    start(F, 'dart');
    throwDart('20', 3);
    throwDart('20', 3);
    expect(finishes(0)).toEqual([]);
    expectAverageInColumn(0);
    expect(finishes(1)).toEqual(FROM_81);
  });

  it('reprise au milieu d’une volée : choix pour les fléchettes restantes', () => {
    saveX01Game({ players: ['Léa', 'Tom'], settings: F, log: [{ kind: 'dart', segment: 19, multiplier: 1 }] });
    navigate('game');
    expect(finishes(0)).toEqual(FROM_62);
  });

  it('solo : choix mis à jour d’une volée à l’autre sur la même ligne', () => {
    saveX01Game({ players: ['Léa'], settings: { ...V, start: 181 }, log: [] });
    navigate('game');
    expect(finishes(0)).toEqual([]);
    type('100');
    expect(finishes(0)).toEqual(FROM_81);
  });

  it('entrée double : rien tant que le joueur n’est pas ouvert', () => {
    start({ ...F, doubleIn: true });
    expect(finishes(0)).toEqual([]);
    expect(row(0).classList.contains('has-finish')).toBe(false);
  });

  it('sortie simple : un triple peut finir', () => {
    start({ ...F, start: 57, doubleOut: false });
    expect(finishes(0)[0]).toBe('T19');
  });

  it('victoire : plus aucun choix', () => {
    start({ ...F, start: 40 }, 'dart');
    expect(finishes(0)[0]).toBe('D20');
    throwDart('20', 2);
    expect(app.querySelector('.x01-finish')).toBeNull();
    expectAverageInColumn(0);
  });

  it('score hors de portée : aucun choix', () => {
    start(V);
    expect(app.querySelector('.x01-finish')).toBeNull();
  });

  it('nom accessible en toutes lettres', () => {
    start(F);
    const box = row(0).querySelector('.x01-finishes')!;
    expect(box.getAttribute('role')).toBe('img');
    expect(box.getAttribute('aria-label')).toMatch(/^Finish possibles : triple 19, double 12 ; /);
    expect(fr.finishDart(20, 1)).toBe('20');
    expect(fr.finishDart(25, 1)).toBe('25');
    expect(fr.finishDart(25, 2)).toBe('bull');
  });
});

describe('écran de partie X01, message de fin de volée et dernière volée', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('volée validée : message, puis dernière volée sur la ligne du joueur', () => {
    start(V);
    expect(message()).toBeNull();
    type('100');
    expect(message()).toEqual(['Léa', '100', 'reste 401']);
    expect(messages()[0].parentElement).toBe(app.querySelector('section.x01'));
    expect(lastVolley(0)).toBe('dern. volée 100');
    expect(lastVolley(1)).toBeNull();
    vi.advanceTimersByTime(VOLLEY_MESSAGE_MS);
    expect(message()).toBeNull();
    expect(lastVolley(0)).toBe('dern. volée 100');
  });

  it('par fléchette : message après la 3e fléchette seulement', () => {
    start(V, 'dart');
    throwDart('20', 3);
    expect(message()).toBeNull();
    throwDart('5');
    expect(message()).toBeNull();
    throwDart('20');
    expect(message()).toEqual(['Léa', '85', 'reste 416']);
    expect(lastVolley(0)).toBe('dern. volée 85');
  });

  it('fin de volée : score des fléchettes lancées, une seule fois ; 0 sans fléchette', () => {
    start(V, 'dart');
    throwDart('20', 3);
    endVolley();
    expect(message()).toEqual(['Léa', '60', 'reste 441']);
    endVolley();
    expect(message()).toEqual(['Tom', '0', 'reste 501']);
    expect(lastVolley(1)).toBe('dern. volée 0');
  });

  it('bust en cours de volée : reste au score de début de volée', () => {
    const vibrate = mockVibrate();
    start({ ...V, start: 81 }, 'dart');
    throwDart('20', 3);
    throwDart('20', 3);
    expect(message()).toEqual(['Léa', 'Bust !', 'reste 81']);
    expect(lastVolley(0)).toBe('dern. volée Bust');
    expect(app.querySelector('.x01-bust')).toBeNull();
    expect(vibrate).toHaveBeenLastCalledWith(200);
  });

  it('entrée double : points retenus seulement', () => {
    start({ ...V, doubleIn: true }, 'dart');
    throwDart('20');
    throwDart('20');
    throwDart('10', 2);
    expect(message()).toEqual(['Léa', '20', 'reste 481']);
    expect(lastVolley(0)).toBe('dern. volée 20');
  });

  it('victoire : aucun message', () => {
    start({ ...V, start: 40 }, 'dart');
    throwDart('20', 2);
    expect(message()).toBeNull();
    start({ ...V, start: 40 });
    type('40');
    dialogButton(fr.yes).click();
    expect(message()).toBeNull();
  });

  it('180 : « 180 ! » dans les deux modes de saisie', () => {
    start(V);
    type('180');
    expect(message()).toEqual(['Léa', '180 !', 'reste 321']);
    expect(lastVolley(0)).toBe('dern. volée 180');
    start(V, 'dart');
    throwDart('20', 3);
    throwDart('20', 3);
    throwDart('20', 3);
    expect(message()).toEqual(['Léa', '180 !', 'reste 321']);
    expect(lastVolley(0)).toBe('dern. volée 180');
  });

  it.each([1, 2, 3, 4])('%i joueur(s) : message à la couleur de celui qui vient de lancer', (count) => {
    const players = ['Léa', 'Tom', 'Maximilien', 'Zoé'].slice(0, count);
    saveX01Preferences({ ...loadX01Preferences(), input: 'volley' });
    saveX01Game({ players, settings: V, log: [] });
    navigate('game');
    const shown = ['100', '180', '0', '60', '45'].map((total) => {
      type(total);
      return [message()![0], messages()[0].style.getPropertyValue('--color')];
    });
    expect(shown).toEqual(shown.map((_, i) => [players[i % count], PLAYER_COLORS[i % count]]));
  });

  it('bust, puis Corriger et Rétablir : couleur du joueur qui a lancé', () => {
    start({ ...V, start: 81 });
    type('60');
    type('100');
    expect(message()).toEqual(['Tom', 'Bust !', 'reste 81']);
    expect(messages()[0].style.getPropertyValue('--color')).toBe(PLAYER_COLORS[1]);
    click('undo');
    click('redo');
    expect(message()).toEqual(['Tom', 'Bust !', 'reste 81']);
    expect(messages()[0].style.getPropertyValue('--color')).toBe(PLAYER_COLORS[1]);
  });

  it('volée à 0 par total : message « 0 » et « dern. volée 0 »', () => {
    start(V);
    type('0');
    expect(message()).toEqual(['Léa', '0', 'reste 501']);
    expect(lastVolley(0)).toBe('dern. volée 0');
  });

  it('joueur qui avait des finishes : moyenne dans sa colonne et dernière volée sous le nom quand la main passe', () => {
    start({ ...V, start: 81 });
    expect(finishes(0)).not.toEqual([]);
    type('20');
    expect(finishes(0)).toEqual([]);
    expectAverageInColumn(0);
    expect(row(0).querySelector('.x01-average')?.textContent).toBe('20,0');
    expect(lastVolley(0)).toBe('dern. volée 20');
    // Son tour revient : finishes de retour, dernière volée retirée.
    type('20');
    expect(finishes(0)).not.toEqual([]);
    expect(lastVolley(0)).toBeNull();
  });

  it('lecteurs d’écran : zone d’annonce permanente, deux volées identiques annoncées toutes les deux', async () => {
    saveX01Game({ players: ['Léa'], settings: V, log: [] });
    navigate('game');
    const zones = app.querySelectorAll<HTMLElement>('section.x01 [role="status"]');
    expect(zones).toHaveLength(1);
    const zone = zones[0];
    expect(zone.textContent).toBe('');
    /** Textes ajoutés à la zone : ce qu'un lecteur d'écran annonce. */
    const announced: (string | null)[] = [];
    const observer = new MutationObserver((records) => {
      for (const r of records) for (const node of r.addedNodes) announced.push(node.textContent);
    });
    observer.observe(zone, { childList: true, subtree: true, characterData: true });
    type('0');
    expect(zone.textContent).toBe('Léa, 0, reste 501');
    type('0');
    expect(zone.isConnected).toBe(true);
    expect(zone.textContent).toBe('Léa, 0, reste 501');
    await Promise.resolve();
    expect(announced).toEqual(['Léa, 0, reste 501', 'Léa, 0, reste 501']);
    click('undo');
    expect(zone.textContent).toBe('');
    observer.disconnect();
  });

  it('entrée double : un joueur pas encore ouvert garde sa mention, sans dernière volée', () => {
    start({ ...V, doubleIn: true });
    type('0');
    expect(message()).toEqual(['Léa', '0', 'reste 501']);
    expect(row(0).querySelector('.x01-pending')?.textContent).toBe(fr.notOpened);
    expect(lastVolley(0)).toBeNull();
  });

  it('un toucher ferme le message sans rien saisir', () => {
    start(V);
    type('100');
    const log = savedLog();
    messages()[0].click();
    expect(message()).toBeNull();
    expect(savedLog()).toEqual(log);
    expect(app.querySelector('output.volley-display')?.textContent).toBe('');
  });

  it('volées rapprochées : le 2e message remplace le 1er et dure toute sa durée', () => {
    start(V);
    type('100');
    vi.advanceTimersByTime(600);
    type('45');
    expect(message()).toEqual(['Tom', '45', 'reste 456']);
    vi.advanceTimersByTime(1900);
    expect(message()).toEqual(['Tom', '45', 'reste 456']);
    vi.advanceTimersByTime(100);
    expect(message()).toBeNull();
  });

  it('corriger : message fermé, dernière volée revenue à la précédente', () => {
    start(V);
    type('100');
    type('45');
    type('26');
    expect(message()?.[1]).toBe('26');
    expect(lastVolley(0)).toBe('dern. volée 26');
    click('undo');
    expect(message()).toBeNull();
    // Son tour est revenu : rien sur sa ligne ; celle de Tom n'a pas bougé.
    expect(lastVolley(0)).toBeNull();
    expect(lastVolley(1)).toBe('dern. volée 45');
    click('undo');
    expect(message()).toBeNull();
    expect(lastVolley(0)).toBe('dern. volée 100');
    expect(lastVolley(1)).toBeNull();
  });

  it('rétablir : message si la saisie remise termine une volée', () => {
    start(V, 'dart');
    throwDart('20');
    throwDart('20');
    endVolley();
    click('undo');
    click('undo');
    click('redo');
    expect(message()).toBeNull();
    click('redo');
    expect(message()).toEqual(['Léa', '40', 'reste 461']);
    expect(lastVolley(0)).toBe('dern. volée 40');
  });

  it('reprise : aucun message, dernières volées affichées', () => {
    saveX01Game({
      players: ['Léa', 'Tom', 'Max'],
      settings: V,
      log: [
        { kind: 'volley', total: 100 },
        { kind: 'volley', total: 45 },
      ],
    });
    navigate('game');
    expect(message()).toBeNull();
    expect([0, 1, 2].map(lastVolley)).toEqual(['dern. volée 100', 'dern. volée 45', null]);
  });

  it('quand son tour revient, la dernière volée quitte la ligne du joueur', () => {
    start(V);
    type('100');
    type('45');
    expect(lastVolley(0)).toBeNull();
    expect(lastVolley(1)).toBe('dern. volée 45');
  });

  it('solo : message affiché, jamais de dernière volée sur la ligne', () => {
    saveX01Game({ players: ['Léa'], settings: V, log: [] });
    navigate('game');
    type('100');
    expect(message()).toEqual(['Léa', '100', 'reste 401']);
    expect(lastVolley(0)).toBeNull();
    type('60');
    expect(lastVolley(0)).toBeNull();
  });

  it('navigation : le message disparaît avec l’écran, sans erreur ensuite', () => {
    start(V);
    type('100');
    navigate('home');
    expect(message()).toBeNull();
    expect(() => {
      escape();
      vi.advanceTimersByTime(2 * VOLLEY_MESSAGE_MS);
      escape();
    }).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
    expect(message()).toBeNull();
  });

  it('Échap ferme la fenêtre de confirmation ouverte pendant le message, sans rien saisir', () => {
    start(V);
    type('100');
    click('quit');
    escape();
    expect(dialog()).toBeNull();
    expect(app.querySelector('section.x01')).not.toBeNull();
    expect(savedLog()).toEqual([{ kind: 'volley', total: 100 }]);
  });
});

describe('formatAverage', () => {
  it('donne « – » avant la première volée, sinon une décimale avec virgule', () => {
    expect(formatAverage({ remaining: 501, opened: true, points: 0, volleys: 0, lastVolley: null })).toBe('–');
    expect(formatAverage({ remaining: 321, opened: true, points: 180, volleys: 3, lastVolley: null })).toBe('60,0');
    expect(formatAverage({ remaining: 401, opened: true, points: 100, volleys: 3, lastVolley: null })).toBe('33,3');
  });
});
