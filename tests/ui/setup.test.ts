import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CLASSIC_TARGETS, classicNumbers, isValidTargets } from '../../src/cricket/numbers';
import { fr } from '../../src/i18n/fr';
import {
  loadGame,
  loadGameKind,
  loadKillerSettings,
  loadNumbersSettings,
  loadRandomOrder,
  loadRecentPlayers,
  loadVariant,
  loadX01Preferences,
  saveGame,
  saveGameKind,
  saveVariant,
} from '../../src/storage';
import type { DrawMessage } from '../../src/tv/protocol';
import { onPublish } from '../../src/tv/publish';
import { currentScreen, navigate } from '../../src/ui/router';
import { variantForStart } from '../../src/ui/setup';
import { installCloseWatcher, pressBack } from './fake-close-watcher';

let app: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  // Jeu de la plupart des essais ; le 301 est proposé par défaut.
  saveGameKind('cricket');
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
});

function nameInputs(): HTMLInputElement[] {
  return [...app.querySelectorAll<HTMLInputElement>('input.player-name')];
}

function button(selector: string): HTMLButtonElement {
  const el = app.querySelector<HTMLButtonElement>(selector);
  if (!el) throw new Error(`bouton introuvable : ${selector}`);
  return el;
}

function type(input: HTMLInputElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('écran de préparation', () => {
  it('propose 2 joueurs par défaut, 15 caractères max par nom', () => {
    navigate('setup');
    expect(nameInputs()).toHaveLength(2);
    expect(nameInputs().every((i) => i.maxLength === 15)).toBe(true);
  });

  it('propose 1 à 6 joueurs', () => {
    navigate('setup');
    const options = [...app.querySelectorAll('.count-option')];
    expect(options.map((option) => option.textContent)).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('prépare et lance une partie à 3 joueurs', () => {
    localStorage.setItem('flechettator.recentPlayers', JSON.stringify(['Tom', 'Zoé']));
    navigate('setup');

    button('[data-count="3"]').click();
    expect(nameInputs()).toHaveLength(3);

    type(nameInputs()[0], 'Léa');
    button('.recent-player[data-name="Tom"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(['Léa', 'Tom', '']);

    button('[data-move="down"][data-index="0"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(['Tom', 'Léa', '']);

    type(nameInputs()[2], ' Max ');
    button('.start-game').click();
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 5, game: 'cricket', players: ['Tom', 'Léa', 'Max'], log: [], numbers: classicNumbers(), variant: 'standard' },
    });
    expect(currentScreen()).toBe('game');
    expect(loadRecentPlayers()).toEqual(['Tom', 'Léa', 'Max', 'Zoé']);
  });

  it('Retour revient à l’accueil, ou ferme d’abord la fenêtre ouverte', () => {
    vi.useFakeTimers();
    installCloseWatcher();
    try {
      localStorage.setItem('flechettator.recentPlayers', JSON.stringify(['Tom']));
      navigate('setup');
      button('.recent-player').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      vi.advanceTimersByTime(500);
      expect(document.querySelector('#forget-player')).not.toBeNull();
      pressBack();
      expect(document.querySelector('.dialog')).toBeNull();
      expect(currentScreen()).toBe('setup');
      expect(loadRecentPlayers()).toEqual(['Tom']);
      pressBack();
      expect(currentScreen()).toBe('home');
      expect(pressBack()).toBe(false);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('n’autorise « Commencer » que lorsque chaque joueur a un nom', () => {
    navigate('setup');
    const hint = () => app.querySelector<HTMLElement>('.start-hint')!;
    expect(button('.start-game').disabled).toBe(true);
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toBe('Saisissez le nom de chaque joueur');
    type(nameInputs()[0], 'Léa');
    type(nameInputs()[1], '   ');
    expect(button('.start-game').disabled).toBe(true);
    type(nameInputs()[1], 'Tom');
    expect(button('.start-game').disabled).toBe(false);
    expect(hint().hidden).toBe(true);
    // Un 3ᵉ joueur sans nom bloque de nouveau.
    button('[data-count="3"]').click();
    expect(button('.start-game').disabled).toBe(true);
  });

  it('refuse deux joueurs du même nom (sans tenir compte de la casse ni des espaces)', () => {
    navigate('setup');
    button('[data-count="3"]').click();
    const hint = () => app.querySelector<HTMLElement>('.start-hint')!;
    type(nameInputs()[0], 'Léa');
    type(nameInputs()[1], 'Tom');
    type(nameInputs()[2], ' tom ');
    expect(button('.start-game').disabled).toBe(true);
    expect(hint().hidden).toBe(false);
    expect(hint().textContent).toBe('Deux joueurs ne peuvent pas avoir le même nom');
    expect(nameInputs().map((i) => i.getAttribute('aria-invalid'))).toEqual([null, 'true', 'true']);

    type(nameInputs()[2], 'Max');
    expect(button('.start-game').disabled).toBe(false);
    expect(hint().hidden).toBe(true);
    expect(nameInputs().every((i) => !i.hasAttribute('aria-invalid'))).toBe(true);
  });

  it('grise la puce d’un joueur récent déjà présent dans un champ', () => {
    localStorage.setItem('flechettator.recentPlayers', JSON.stringify(['Tom', 'Zoé']));
    navigate('setup');
    button('.recent-player[data-name="Tom"]').click();
    expect(button('.recent-player[data-name="Tom"]').disabled).toBe(true);
    expect(button('.recent-player[data-name="Zoé"]').disabled).toBe(false);
    // Saisie au clavier : la puce suit sans redessiner l'écran.
    type(nameInputs()[1], 'zoé');
    expect(button('.recent-player[data-name="Zoé"]').disabled).toBe(true);
    type(nameInputs()[0], '');
    expect(button('.recent-player[data-name="Tom"]').disabled).toBe(false);
  });

  it('ne fait rien quand on touche une puce alors que tous les champs sont remplis', () => {
    localStorage.setItem('flechettator.recentPlayers', JSON.stringify(['Tom']));
    navigate('setup');
    type(nameInputs()[0], 'Léa');
    type(nameInputs()[1], 'Max');
    button('.recent-player[data-name="Tom"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(['Léa', 'Max']);
  });

  it('garde les noms saisis quand on change le nombre de joueurs', () => {
    navigate('setup');
    type(nameInputs()[0], 'Léa');
    button('[data-count="4"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(['Léa', '', '', '']);
  });

  it('garde les 6 noms quand on réduit puis augmente, et lance la partie à 6', () => {
    const names = ['Léa', 'Tom', 'Max', 'Zoé', 'Ana', 'Noé'];
    navigate('setup');
    button('[data-count="6"]').click();
    names.forEach((name, i) => type(nameInputs()[i], name));
    button('[data-count="2"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(names.slice(0, 2));
    button('[data-count="6"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(names);
    button('.start-game').click();
    expect(loadGame()).toMatchObject({ status: 'ok', game: { players: names } });
  });

  it('désactive ↑ sur le premier joueur et ↓ sur le dernier', () => {
    navigate('setup');
    expect(button('[data-move="up"][data-index="0"]').disabled).toBe(true);
    expect(button('[data-move="down"][data-index="1"]').disabled).toBe(true);
  });
});

/** Puce du joueur récent `name`. */
function chip(name: string): HTMLButtonElement {
  return button(`.recent-player[data-name="${name}"]`);
}

function pointer(target: Element, type: string, x = 0, y = 0): void {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y }));
}

/** Appui de `ms` millisecondes sur `target`, relâché puis suivi du clic que le navigateur émet. */
function press(target: HTMLElement, ms: number): void {
  pointer(target, 'pointerdown');
  vi.advanceTimersByTime(ms);
  pointer(target, 'pointerup');
  target.click();
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.dialog');
}

function dialogButton(label: string): HTMLButtonElement {
  const found = [...(dialog()?.querySelectorAll('button') ?? [])].find(
    (b) => b.textContent === label,
  );
  if (!found) throw new Error(`bouton de la fenêtre introuvable : ${label}`);
  return found;
}

describe('suppression d’un joueur récent (appui long)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.setItem('flechettator.recentPlayers', JSON.stringify(['Tom', 'Zoé', 'Max']));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('affiche l’aide sous les puces et bloque le menu contextuel natif', () => {
    navigate('setup');
    expect(app.querySelector('.chips + .hint')?.textContent).toBe(
      'Appui long pour supprimer un joueur',
    );
    const menu = new Event('contextmenu', { bubbles: true, cancelable: true });
    chip('Tom').dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
  });

  it('demande confirmation après 500 ms sans remplir le champ', () => {
    navigate('setup');
    pointer(chip('Zoé'), 'pointerdown');
    vi.advanceTimersByTime(499);
    expect(dialog()).toBeNull();
    vi.advanceTimersByTime(1);
    expect(dialog()?.textContent).toContain('Supprimer Zoé des joueurs récents ?');
    pointer(chip('Zoé'), 'pointerup');
    chip('Zoé').click();
    expect(nameInputs().map((i) => i.value)).toEqual(['', '']);
    expect(dialogButton('Garder')).toBe(document.activeElement);
  });

  it('« Supprimer » retire le joueur de la liste et des puces, sans toucher aux champs ni à la partie', () => {
    saveGame({ players: ['Zoé', 'Tom'], log: [{ player: 0, target: 20 }], numbers: classicNumbers() });
    const before = loadGame();
    navigate('setup');
    type(nameInputs()[0], 'Zoé');
    press(chip('Zoé'), 500);
    dialogButton('Supprimer').click();
    expect(dialog()).toBeNull();
    expect(loadRecentPlayers()).toEqual(['Tom', 'Max']);
    expect(app.querySelector('.recent-player[data-name="Zoé"]')).toBeNull();
    expect(nameInputs().map((i) => i.value)).toEqual(['Zoé', '']);
    expect(loadGame()).toEqual(before);
  });

  it('masque la section quand le dernier joueur récent est supprimé', () => {
    localStorage.setItem('flechettator.recentPlayers', JSON.stringify(['Tom']));
    navigate('setup');
    press(chip('Tom'), 500);
    dialogButton('Supprimer').click();
    expect(app.querySelector('.chips')).toBeNull();
    expect(app.querySelector('.hint:not(.start-hint)')).toBeNull();
  });

  it('« Garder » ferme la fenêtre ; la puce sert de nouveau normalement', () => {
    navigate('setup');
    press(chip('Tom'), 500);
    dialogButton('Garder').click();
    expect(dialog()).toBeNull();
    expect(loadRecentPlayers()).toEqual(['Tom', 'Zoé', 'Max']);
    press(chip('Tom'), 100);
    expect(nameInputs().map((i) => i.value)).toEqual(['Tom', '']);
  });

  it('un appui court remplit le champ sans ouvrir de fenêtre', () => {
    navigate('setup');
    press(chip('Max'), 300);
    vi.advanceTimersByTime(1000);
    expect(dialog()).toBeNull();
    expect(nameInputs().map((i) => i.value)).toEqual(['Max', '']);
  });

  it('un déplacement de plus de 10 px annule l’appui long', () => {
    navigate('setup');
    pointer(chip('Tom'), 'pointerdown', 100, 100);
    pointer(chip('Tom'), 'pointermove', 105, 106);
    pointer(chip('Tom'), 'pointermove', 100, 111);
    vi.advanceTimersByTime(1000);
    expect(dialog()).toBeNull();
  });

  it('un petit déplacement n’annule pas l’appui long', () => {
    navigate('setup');
    pointer(chip('Tom'), 'pointerdown', 100, 100);
    pointer(chip('Tom'), 'pointermove', 106, 108);
    vi.advanceTimersByTime(500);
    expect(dialog()).not.toBeNull();
  });

  it.each(['pointerup', 'pointercancel', 'pointerleave'])('%s avant 500 ms annule l’appui long', (type) => {
    navigate('setup');
    pointer(chip('Tom'), 'pointerdown');
    vi.advanceTimersByTime(200);
    pointer(chip('Tom'), type);
    vi.advanceTimersByTime(1000);
    expect(dialog()).toBeNull();
  });
});

/** Case « Ordre aléatoire ». */
function randomOrderBox(): HTMLInputElement {
  const el = app.querySelector<HTMLInputElement>('input.random-order');
  if (!el) throw new Error('case « Ordre aléatoire » introuvable');
  return el;
}

function check(box: HTMLInputElement, checked: boolean): void {
  box.checked = checked;
  box.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Préparation à 3 joueurs nommés Léa, Tom, Max. */
function threePlayers(): void {
  navigate('setup');
  button('[data-count="3"]').click();
  ['Léa', 'Tom', 'Max'].forEach((name, i) => type(nameInputs()[i], name));
}

describe('ordre aléatoire', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it('est une case décochée par défaut, mémorisée d’une préparation à l’autre', () => {
    navigate('setup');
    const box = randomOrderBox();
    expect(box.type).toBe('checkbox');
    expect(box.checked).toBe(false);
    expect(box.closest('label')?.textContent).toBe('🎲 Ordre aléatoire');
    check(box, true);
    expect(loadRandomOrder()).toBe(true);
    navigate('home');
    navigate('setup');
    expect(randomOrderBox().checked).toBe(true);
  });

  it('cochée : masque la poignée et les boutons ↑/↓, qui reviennent une fois décochée', () => {
    const hidden = (): boolean[] =>
      [...app.querySelectorAll<HTMLElement>('.player-row .drag-handle, .player-row .move')].map((el) => el.hidden === true);
    threePlayers();
    expect(hidden()).toEqual(Array(9).fill(false));
    check(randomOrderBox(), true);
    expect(hidden()).toEqual(Array(9).fill(true));
    expect(app.querySelector('.player-list')?.classList.contains('unordered')).toBe(true);
    expect(nameInputs().map((input) => input.value)).toEqual(['Léa', 'Tom', 'Max']);

    // Le choix tient quand l'écran est redessiné ou rouvert.
    button('[data-count="4"]').click();
    expect(hidden()).toEqual(Array(12).fill(true));
    navigate('home');
    navigate('setup');
    expect(hidden()).toEqual(Array(6).fill(true));

    check(randomOrderBox(), false);
    expect(hidden()).toEqual(Array(6).fill(false));
    expect(app.querySelector('.player-list')?.classList.contains('unordered')).toBe(false);
  });

  it('est désactivée avec un seul joueur', () => {
    navigate('setup');
    button('[data-count="1"]').click();
    expect(randomOrderBox().disabled).toBe(true);
  });

  it('décochée : la partie démarre tout de suite dans l’ordre affiché', () => {
    threePlayers();
    button('.start-game').click();
    expect(currentScreen()).toBe('game');
    expect(loadGame()).toEqual({ status: 'ok', game: { v: 5, game: 'cricket', players: ['Léa', 'Tom', 'Max'], log: [], numbers: classicNumbers(), variant: 'standard' } });
  });

  it('cochée : tire l’ordre au sort avec une animation, puis démarre la partie', async () => {
    threePlayers();
    check(randomOrderBox(), true);
    // random() = 0 : Fisher-Yates donne [1, 2, 0] → Tom, Max, Léa.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    button('.start-game').click();
    expect(app.querySelector('.setup')?.hasAttribute('inert')).toBe(true);
    // Le mélange se joue en plein écran, hors du formulaire.
    expect(app.querySelector('.setup .order-rows')).toBeNull();
    expect(app.querySelector('.order-reveal h2')?.textContent).toBe('Tirage au sort…');
    expect([...app.querySelectorAll('.order-reveal .shuffling li')].map((li) => li.textContent)).toEqual([
      'Léa',
      'Tom',
      'Max',
    ]);
    expect(currentScreen()).toBe('setup');
    expect(loadGame()).toEqual({ status: 'none' });

    await vi.advanceTimersByTimeAsync(1500);
    const reveal = app.querySelector<HTMLElement>('.order-reveal');
    expect(reveal?.querySelector('.shuffling')).not.toBeNull();
    // Fin du mélange (~2,6 s) : l'ordre tiré s'affiche dans le même panneau.
    await vi.advanceTimersByTimeAsync(1100);
    expect(app.querySelector('.order-reveal')).toBe(reveal);
    expect(reveal?.querySelector('.shuffling')).toBeNull();
    expect(reveal?.querySelector('h2')?.textContent).toBe('Ordre de jeu');
    // Repère de la feuille de style, qui réduit les noms à 5 et 6 joueurs.
    expect(reveal?.classList).toContain('count-3');
    expect([...reveal!.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Tom',
      'Max',
      'Léa',
    ]);
    expect(currentScreen()).toBe('setup');
    expect(loadGame()).toEqual({ status: 'none' });

    // La partie démarre seule 3 s plus tard.
    await vi.advanceTimersByTimeAsync(2900);
    expect(currentScreen()).toBe('setup');
    await vi.advanceTimersByTimeAsync(100);
    expect(currentScreen()).toBe('game');
    expect(app.querySelector('.order-reveal')).toBeNull();
    expect(loadGame()).toEqual({ status: 'ok', game: { v: 5, game: 'cricket', players: ['Tom', 'Max', 'Léa'], log: [], numbers: classicNumbers(), variant: 'standard' } });
  });

  it('un toucher pendant le mélange montre l’ordre, un double toucher ne le ferme pas', async () => {
    threePlayers();
    check(randomOrderBox(), true);
    button('.start-game').click();
    const title = (): string | null | undefined => app.querySelector('.order-reveal h2')?.textContent;
    const touch = (): void => app.querySelector<HTMLElement>('.order-reveal')!.click();
    await vi.advanceTimersByTimeAsync(200);
    touch();
    await vi.advanceTimersByTimeAsync(0);
    expect(title()).toBe('Tirage au sort…');
    await vi.advanceTimersByTimeAsync(200);
    touch();
    await vi.advanceTimersByTimeAsync(0);
    expect(title()).toBe('Ordre de jeu');
    await vi.advanceTimersByTimeAsync(100);
    touch();
    await vi.advanceTimersByTimeAsync(300);
    expect(title()).toBe('Ordre de jeu');
    touch();
    await vi.advanceTimersByTimeAsync(0);
    expect(currentScreen()).toBe('game');
  });

  it('un toucher sur l’ordre affiché lance la partie sans attendre', async () => {
    threePlayers();
    check(randomOrderBox(), true);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(3000);
    app.querySelector<HTMLElement>('.order-reveal')!.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(currentScreen()).toBe('game');
  });

  it('ne lance pas de partie si l’on quitte l’écran pendant l’affichage de l’ordre', async () => {
    threePlayers();
    check(randomOrderBox(), true);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(3000);
    expect(app.querySelector('.order-reveal')).not.toBeNull();
    navigate('home');
    await vi.runAllTimersAsync();
    expect(currentScreen()).toBe('home');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('ne lance pas de partie si l’on quitte l’écran pendant le tirage', async () => {
    threePlayers();
    check(randomOrderBox(), true);
    button('.start-game').click();
    navigate('home');
    await vi.runAllTimersAsync();
    expect(currentScreen()).toBe('home');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('sans animation si le système demande de réduire les animations', async () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({ matches: query.includes('reduce') }),
    });
    threePlayers();
    check(randomOrderBox(), true);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(0);
    // Pas de mélange animé, mais l'ordre tiré est quand même annoncé.
    expect(app.querySelector('.order-reveal')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    expect(currentScreen()).toBe('game');
    expect(loadGame()).toEqual({ status: 'ok', game: { v: 5, game: 'cricket', players: ['Tom', 'Max', 'Léa'], log: [], numbers: classicNumbers(), variant: 'standard' } });
  });
});

describe('tirage au sort annoncé à l’écran relié', () => {
  /** Tirages et états envoyés, dans l'ordre. */
  let sent: (DrawMessage | 'état')[];
  const names = { players: ['Léa', 'Tom', 'Max'], order: [1, 2, 0] };

  beforeEach(() => {
    vi.useFakeTimers();
    // random() = 0 : Fisher-Yates donne [1, 2, 0] → Tom, Max, Léa.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    sent = [];
    threePlayers();
    // L'affiche de la préparation a ses propres tests (tests/tv/publish.test.ts).
    onPublish((message) => {
      if (message.t !== 'setup') sent.push(message.t === 'draw' ? message : 'état');
    });
  });

  afterEach(() => {
    onPublish(null);
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('mélange au début, ordre à l’annonce, puis la partie', async () => {
    type(nameInputs()[0], ' Léa ');
    check(randomOrderBox(), true);
    button('.start-game').click();
    expect(sent).toEqual([{ t: 'draw', ...names, phase: 'shuffle' }]);
    await vi.advanceTimersByTimeAsync(2500);
    expect(sent).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(app.querySelector('.order-reveal')).not.toBeNull();
    expect(sent.slice(1)).toEqual([{ t: 'draw', ...names, phase: 'reveal' }]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(currentScreen()).toBe('game');
    expect(sent.slice(2)).toEqual(['état']);
  });

  it('animations réduites sur le téléphone : l’annonce seulement', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }));
    check(randomOrderBox(), true);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(0);
    expect(sent).toEqual([{ t: 'draw', ...names, phase: 'reveal' }]);
  });

  it('écran quitté pendant le mélange : pas d’annonce', async () => {
    check(randomOrderBox(), true);
    button('.start-game').click();
    navigate('home');
    await vi.runAllTimersAsync();
    expect(sent.slice(1)).toEqual(['état']);
  });

  it.each([
    ['le mélange', 1000, ['shuffle']],
    ['l’annonce de l’ordre', 3000, ['shuffle', 'reveal']],
  ])('Retour pendant %s : accueil, aucune partie lancée, l’écran relié quitte le tirage', async (_, ms, phases) => {
    installCloseWatcher();
    navigate('setup');
    threePlayers();
    check(randomOrderBox(), true);
    sent = [];
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(ms);
    expect(pressBack()).toBe(true);
    expect(currentScreen()).toBe('home');
    await vi.runAllTimersAsync();
    expect(currentScreen()).toBe('home');
    expect(loadGame()).toEqual({ status: 'none' });
    expect(sent).toEqual([...phases.map((phase) => ({ t: 'draw', ...names, phase })), 'état']);
    expect(pressBack()).toBe(false);
  });

  it('sans ordre aléatoire, ou à 1 joueur : aucun tirage', () => {
    button('.start-game').click();
    expect(sent).toEqual(['état']);
    navigate('setup');
    check(randomOrderBox(), true);
    button('[data-count="1"]').click();
    type(nameInputs()[0], 'Léa');
    sent = [];
    button('.start-game').click();
    expect(sent).toEqual(['état']);
  });

  it('envoi impossible : le tirage du téléphone continue', async () => {
    onPublish(() => {
      throw new Error('liaison fermée');
    });
    check(randomOrderBox(), true);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(5600);
    expect(currentScreen()).toBe('game');
  });
});

/** Numéros de la partie lancée (échoue si aucune partie n'est sauvegardée). */
function startedNumbers() {
  const saved = loadGame();
  if (saved.status !== 'ok' || saved.game.game !== 'cricket') throw new Error('aucune partie lancée');
  return saved.game.numbers;
}

function pressed(selector: string): boolean {
  return button(selector).getAttribute('aria-pressed') === 'true';
}

function startHint(): HTMLElement {
  return app.querySelector<HTMLElement>('.start-hint')!;
}

function countText(): string {
  return app.querySelector('.numbers-count')?.textContent ?? '';
}

/** Préparation à 2 joueurs nommés Léa et Tom. */
function twoPlayers(): void {
  navigate('setup');
  ['Léa', 'Tom'].forEach((name, i) => type(nameInputs()[i], name));
}

describe('numéros', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('Classique par défaut : lance la partie sur 15-20 + B', () => {
    twoPlayers();
    expect(app.querySelector('fieldset.numbers legend')?.textContent).toBe('Numéros');
    expect(
      [...app.querySelectorAll('.numbers-mode')].map((b) => b.textContent),
    ).toEqual(['Classique', 'Au choix', 'Aléatoire']);
    expect(pressed('[data-mode="classic"]')).toBe(true);
    expect(app.querySelector('.target-chip')).toBeNull();
    expect(app.querySelector('.include-bull')).toBeNull();
    button('.start-game').click();
    expect(startedNumbers()).toEqual(classicNumbers());
  });

  it('Au choix : 7 cases cochées, les autres bloquées, partie lancée sur ces cases triées', () => {
    twoPlayers();
    button('[data-mode="custom"]').click();
    expect(pressed('[data-mode="custom"]')).toBe(true);
    const chips = [...app.querySelectorAll<HTMLButtonElement>('.target-chip')];
    expect(chips.map((c) => c.textContent)).toEqual([
      ...Array.from({ length: 20 }, (_, i) => String(i + 1)),
      'B',
    ]);
    expect(chips.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.target)).toEqual(
      ['15', '16', '17', '18', '19', '20', '25'],
    );
    expect(countText()).toBe('7/7');
    expect(button('[data-target="3"]').disabled).toBe(true);

    button('[data-target="20"]').click();
    expect(countText()).toBe('6/7');
    expect(button('.start-game').disabled).toBe(true);
    expect(startHint().hidden).toBe(false);
    expect(startHint().textContent).toBe('Choisissez 7 numéros');
    expect(button('[data-target="3"]').disabled).toBe(false);

    button('[data-target="3"]').click();
    expect(countText()).toBe('7/7');
    expect(button('.start-game').disabled).toBe(false);
    button('.start-game').click();
    expect(startedNumbers()).toEqual({
      mode: 'custom',
      includeBull: true,
      targets: [19, 18, 17, 16, 15, 3, 25],
    });
  });

  it('aperçu sur une cible en Au choix seulement, mis à jour à chaque toucher', () => {
    twoPlayers();
    expect(app.querySelector('.numbers .board-preview')).toBeNull();
    button('[data-mode="custom"]').click();
    const selectedOnBoard = () =>
      [...app.querySelectorAll('.numbers .board-preview .board-sector.on')]
        .map((s) => Number(s.getAttribute('data-target')))
        .sort((a, b) => a - b);
    expect(selectedOnBoard()).toEqual([15, 16, 17, 18, 19, 20, 25]);
    button('[data-target="20"]').click();
    button('[data-target="3"]').click();
    expect(selectedOnBoard()).toEqual([3, 15, 16, 17, 18, 19, 25]);
    button('[data-mode="random"]').click();
    expect(app.querySelector('.numbers .board-preview')).toBeNull();
  });

  it('le nom manquant passe avant « Choisissez 7 numéros »', () => {
    navigate('setup');
    button('[data-mode="custom"]').click();
    button('[data-target="20"]').click();
    expect(startHint().textContent).toBe('Saisissez le nom de chaque joueur');
  });

  it('retour en Classique débloque Commencer', () => {
    twoPlayers();
    button('[data-mode="custom"]').click();
    button('[data-target="20"]').click();
    expect(button('.start-game').disabled).toBe(true);
    button('[data-mode="classic"]').click();
    expect(button('.start-game').disabled).toBe(false);
    expect(startHint().hidden).toBe(true);
  });

  it('Aléatoire avec Bull (par défaut) : 6 numéros tirés + Bull', () => {
    twoPlayers();
    button('[data-mode="random"]').click();
    const box = app.querySelector<HTMLInputElement>('input.include-bull')!;
    expect(box.checked).toBe(true);
    expect(box.closest('label')?.textContent).toBe('Inclure le Bull');
    button('.start-game').click();
    const numbers = startedNumbers();
    expect(numbers.mode).toBe('random');
    expect(numbers.includeBull).toBe(true);
    expect(isValidTargets(numbers.targets)).toBe(true);
    expect(numbers.targets.at(-1)).toBe(25);
  });

  it('Aléatoire sans Bull : 7 numéros tirés, pas de 25', () => {
    twoPlayers();
    button('[data-mode="random"]').click();
    check(app.querySelector<HTMLInputElement>('input.include-bull')!, false);
    button('.start-game').click();
    const numbers = startedNumbers();
    expect(numbers).toMatchObject({ mode: 'random', includeBull: false });
    expect(isValidTargets(numbers.targets)).toBe(true);
    expect(numbers.targets).not.toContain(25);
  });

  it('réglages mémorisés à chaque changement et relus à la réouverture', () => {
    navigate('setup');
    button('[data-mode="custom"]').click();
    button('[data-target="20"]').click();
    expect(loadNumbersSettings()).toEqual({
      mode: 'custom',
      custom: [19, 18, 17, 16, 15, 25],
      includeBull: true,
    });
    navigate('home');
    navigate('setup');
    expect(pressed('[data-mode="custom"]')).toBe(true);
    expect(pressed('[data-target="20"]')).toBe(false);
    expect(countText()).toBe('6/7');

    button('[data-mode="random"]').click();
    check(app.querySelector<HTMLInputElement>('input.include-bull')!, false);
    expect(loadNumbersSettings()).toMatchObject({ mode: 'random', includeBull: false });
    navigate('home');
    navigate('setup');
    expect(app.querySelector<HTMLInputElement>('input.include-bull')!.checked).toBe(false);
  });

  it('changer de mode garde les noms saisis', () => {
    twoPlayers();
    button('[data-mode="custom"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(['Léa', 'Tom']);
  });

  it('avec l’ordre aléatoire : numéros tirés au lancement, après l’ordre', async () => {
    vi.useFakeTimers();
    threePlayers();
    check(randomOrderBox(), true);
    button('[data-mode="random"]').click();
    button('.start-game').click();
    expect(loadGame()).toEqual({ status: 'none' });
    await vi.runAllTimersAsync();
    expect(currentScreen()).toBe('game');
    const numbers = startedNumbers();
    expect(numbers.mode).toBe('random');
    expect(isValidTargets(numbers.targets)).toBe(true);
    expect(numbers.targets).not.toEqual([...CLASSIC_TARGETS]);
  });
});

describe('variante', () => {
  it('affiche le bloc Variante avant Numéros, Standard par défaut', () => {
    navigate('setup');
    const group = app.querySelector('fieldset.variant')!;
    expect(group.querySelector('legend')?.textContent).toBe('Variante');
    expect(
      [...app.querySelectorAll('.variant-option')].map((b) => b.textContent),
    ).toEqual(['Standard', 'Cut Throat']);
    expect(group.nextElementSibling).toBe(app.querySelector('fieldset.numbers'));
    expect(pressed('[data-variant="standard"]')).toBe(true);
    expect(pressed('[data-variant="cutthroat"]')).toBe(false);
  });

  it('mémorise Cut Throat et lance la partie dans cette variante', () => {
    twoPlayers();
    button('[data-variant="cutthroat"]').click();
    expect(loadVariant()).toBe('cutthroat');
    expect(pressed('[data-variant="cutthroat"]')).toBe(true);
    expect(pressed('[data-variant="standard"]')).toBe(false);
    // Le changement de variante ne perd pas les noms saisis.
    expect(nameInputs().map((i) => i.value)).toEqual(['Léa', 'Tom']);
    navigate('home');
    navigate('setup');
    expect(pressed('[data-variant="cutthroat"]')).toBe(true);
    ['Léa', 'Tom'].forEach((name, i) => type(nameInputs()[i], name));
    button('.start-game').click();
    const saved = loadGame();
    expect(saved.status === 'ok' && saved.game.game === 'cricket' && saved.game.variant).toBe('cutthroat');
  });

  it('solo : Cut Throat désactivé, réglage conservé', () => {
    saveVariant('cutthroat');
    navigate('setup');
    button('[data-count="1"]').click();
    expect(button('[data-variant="cutthroat"]').disabled).toBe(true);
    expect(pressed('[data-variant="cutthroat"]')).toBe(false);
    expect(pressed('[data-variant="standard"]')).toBe(true);
    // Toucher le bouton désactivé ne change rien.
    button('[data-variant="cutthroat"]').click();
    expect(loadVariant()).toBe('cutthroat');

    button('[data-count="2"]').click();
    expect(button('[data-variant="cutthroat"]').disabled).toBe(false);
    expect(pressed('[data-variant="cutthroat"]')).toBe(true);

    button('[data-count="1"]').click();
    type(nameInputs()[0], 'Léa');
    button('.start-game').click();
    const saved = loadGame();
    expect(saved.status === 'ok' && saved.game.game === 'cricket' && saved.game.variant).toBe('standard');
    expect(loadVariant()).toBe('cutthroat');
  });

  it('variantForStart force Standard sous 2 joueurs', () => {
    expect(variantForStart('cutthroat', 1)).toBe('standard');
    expect(variantForStart('cutthroat', 2)).toBe('cutthroat');
    expect(variantForStart('standard', 4)).toBe('standard');
  });
});

describe('jeu', () => {
  it('301 à la première utilisation', () => {
    localStorage.clear();
    navigate('setup');
    expect(pressed('[data-kind="x01"]')).toBe(true);
    expect(pressed('[data-kind="cricket"]')).toBe(false);
  });

  it('Cricket : sélecteur en premier, blocs Variante et Numéros affichés', () => {
    navigate('setup');
    const group = app.querySelector('fieldset.game-kind')!;
    expect(group.querySelector('legend')?.textContent).toBe(fr.gameKind);
    expect(app.querySelector('fieldset')).toBe(group);
    expect(
      [...app.querySelectorAll('.game-kind-option')].map((b) => b.textContent),
    ).toEqual([fr.gameX01, fr.gameCricket, fr.gameKiller, fr.gameClock]);
    expect(pressed('[data-kind="cricket"]')).toBe(true);
    expect(pressed('[data-kind="x01"]')).toBe(false);
    expect(app.querySelector('fieldset.variant')).not.toBeNull();
    expect(app.querySelector('fieldset.numbers')).not.toBeNull();
    expect(app.querySelector('fieldset.x01-start')).toBeNull();
  });

  it('301 / 501 : réglages X01 à la place, choix mémorisé', () => {
    navigate('setup');
    button('[data-kind="x01"]').click();
    expect(loadGameKind()).toBe('x01');
    expect(pressed('[data-kind="x01"]')).toBe(true);
    expect(app.querySelector('fieldset.variant')).toBeNull();
    expect(app.querySelector('fieldset.numbers')).toBeNull();
    expect(app.querySelector('fieldset.x01-start legend')?.textContent).toBe(fr.x01Start);
    expect(
      [...app.querySelectorAll('.x01-preset')].map((b) => b.textContent),
    ).toEqual(['301', '501', '701', fr.x01Custom]);
    expect(pressed('[data-preset="501"]')).toBe(true);
    expect(app.querySelector('input.x01-custom')).toBeNull();
    expect(app.querySelector<HTMLInputElement>('input.double-out')!.checked).toBe(true);
    expect(app.querySelector<HTMLInputElement>('input.double-in')!.checked).toBe(false);
    // Le mode de saisie se choisit sur l'écran de partie (décision PO).
    expect(app.querySelector('fieldset.x01-input')).toBeNull();
    expect(app.querySelector('[data-input]')).toBeNull();

    navigate('home');
    navigate('setup');
    expect(pressed('[data-kind="x01"]')).toBe(true);
  });

  it('entrée double et sortie double côte à côte, sur une même ligne', () => {
    navigate('setup');
    button('[data-kind="x01"]').click();
    const doubleIn = app.querySelector('input.double-in')!.closest('label')!;
    const doubleOut = app.querySelector('input.double-out')!.closest('label')!;
    expect(doubleIn.parentElement?.classList.contains('x01-doubles')).toBe(true);
    expect(doubleOut.parentElement).toBe(doubleIn.parentElement);
    expect(doubleIn.nextElementSibling).toBe(doubleOut);
  });

  it('lance une partie X01 avec les réglages choisis', () => {
    navigate('setup');
    button('[data-kind="x01"]').click();
    button('[data-preset="301"]').click();
    const doubleIn = app.querySelector<HTMLInputElement>('input.double-in')!;
    doubleIn.checked = true;
    doubleIn.dispatchEvent(new Event('change', { bubbles: true }));
    expect(loadX01Preferences()).toEqual({
      preset: 301,
      custom: '',
      doubleIn: true,
      doubleOut: true,
      input: 'volley',
    });
    ['Léa', 'Tom'].forEach((name, i) => type(nameInputs()[i], name));
    button('.start-game').click();
    const saved = loadGame();
    expect(saved.status).toBe('ok');
    expect(saved.status === 'ok' && saved.game).toMatchObject({
      game: 'x01',
      players: ['Léa', 'Tom'],
      log: [],
    });
    // Réglages de la partie sans mode de saisie.
    expect(saved.status === 'ok' && saved.game.game === 'x01' && saved.game.settings).toEqual({
      start: 301,
      doubleIn: true,
      doubleOut: true,
    });
    expect(currentScreen()).toBe('game');
    expect(loadRecentPlayers()).toEqual(['Léa', 'Tom']);
  });

  it('départ libre : Commencer désactivé hors 2..9999, aide affichée', () => {
    navigate('setup');
    button('[data-kind="x01"]').click();
    type(nameInputs()[0], 'Léa');
    button('[data-preset="custom"]').click();
    const custom = () => app.querySelector<HTMLInputElement>('input.x01-custom')!;
    expect(custom()).not.toBeNull();
    expect(custom().getAttribute('inputmode')).toBe('numeric');
    // Un nom manquant est signalé en priorité.
    expect(button('.start-game').disabled).toBe(true);
    expect(startHint().textContent).toBe(fr.nameRequired);
    type(nameInputs()[1], 'Tom');
    expect(button('.start-game').disabled).toBe(true);
    expect(startHint().hidden).toBe(false);
    expect(startHint().textContent).toBe(fr.startScoreRequired);

    const field = custom();
    type(field, '1');
    expect(button('.start-game').disabled).toBe(true);
    type(field, '10000');
    expect(button('.start-game').disabled).toBe(true);
    type(field, '1001');
    // La saisie ne redessine pas l'écran : le champ reste le même élément.
    expect(custom()).toBe(field);
    expect(button('.start-game').disabled).toBe(false);
    expect(startHint().hidden).toBe(true);
    expect(loadX01Preferences().custom).toBe('1001');

    button('.start-game').click();
    const saved = loadGame();
    expect(saved.status === 'ok' && saved.game.game === 'x01' && saved.game.settings.start).toBe(1001);
  });

  it('avec l’ordre aléatoire : lance la partie X01 après le tirage', async () => {
    vi.useFakeTimers();
    try {
      twoPlayers();
      button('[data-kind="x01"]').click();
      check(randomOrderBox(), true);
      // random() = 0 : Fisher-Yates sur 2 joueurs → [1, 0] → Tom, Léa.
      vi.spyOn(Math, 'random').mockReturnValue(0);
      button('.start-game').click();
      expect(app.querySelector('.order-reveal h2')?.textContent).toBe('Tirage au sort…');
      expect(loadGame()).toEqual({ status: 'none' });
      await vi.runAllTimersAsync();
      expect(currentScreen()).toBe('game');
      const saved = loadGame();
      expect(saved.status === 'ok' && saved.game).toMatchObject({
        game: 'x01',
        players: ['Tom', 'Léa'],
        settings: { start: 501, doubleIn: false, doubleOut: true },
        log: [],
      });
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it('changer de jeu garde les noms saisis', () => {
    navigate('setup');
    type(nameInputs()[0], 'Léa');
    button('[data-kind="x01"]').click();
    expect(nameInputs()[0].value).toBe('Léa');
    button('[data-kind="cricket"]').click();
    expect(loadGameKind()).toBe('cricket');
    expect(nameInputs()[0].value).toBe('Léa');
  });
});

/** Partie de Killer lancée (échoue si aucune n'est sauvegardée). */
function startedKiller() {
  const saved = loadGame();
  if (saved.status !== 'ok' || saved.game.game !== 'killer') throw new Error('aucune partie de Killer lancée');
  return saved.game;
}

/** Titre du panneau plein écran affiché (ordre ou numéros), ou `undefined`. */
function revealTitle(): string | null | undefined {
  return app.querySelector('.order-reveal h2')?.textContent;
}

function reveal(): HTMLElement {
  return app.querySelector<HTMLElement>('.order-reveal')!;
}

describe('Killer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    onPublish(null);
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('réglages Vies et Touches à la place de ceux des autres jeux', () => {
    navigate('setup');
    button('[data-kind="killer"]').click();
    expect(loadGameKind()).toBe('killer');
    expect(pressed('[data-kind="killer"]')).toBe(true);
    const lives = app.querySelector('fieldset.killer-lives')!;
    expect(lives.querySelector('legend')?.textContent).toBe('Vies');
    expect([...lives.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['3', '5']);
    const hits = app.querySelector('fieldset.killer-hits')!;
    expect(hits.querySelector('legend')?.textContent).toBe('Touches');
    expect([...hits.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Tout compte',
      'Doubles seulement',
    ]);
    expect(pressed('[data-lives="5"]')).toBe(true);
    expect(pressed('[data-hits="all"]')).toBe(true);
    for (const other of ['.variant', '.numbers', '.x01-start', '.x01-doubles']) {
      expect(app.querySelector(other)).toBeNull();
    }
    button('[data-kind="cricket"]').click();
    expect(app.querySelector('.killer-lives, .killer-hits')).toBeNull();
  });

  it('réglages mémorisés à chaque changement et relus à la réouverture', () => {
    navigate('setup');
    button('[data-kind="killer"]').click();
    button('[data-lives="3"]').click();
    expect(loadKillerSettings()).toEqual({ lives: 3, doublesOnly: false });
    button('[data-hits="doubles"]').click();
    expect(loadKillerSettings()).toEqual({ lives: 3, doublesOnly: true });
    navigate('home');
    navigate('setup');
    expect(pressed('[data-lives="3"]')).toBe(true);
    expect(pressed('[data-lives="5"]')).toBe(false);
    expect(pressed('[data-hits="doubles"]')).toBe(true);
    button('[data-hits="all"]').click();
    expect(loadKillerSettings()).toEqual({ lives: 3, doublesOnly: false });
  });

  it('1 joueur impossible : on passe à 2, et le Cricket réactive « 1 » sans y revenir', () => {
    navigate('setup');
    button('[data-count="1"]').click();
    button('[data-kind="killer"]').click();
    expect(button('[data-count="1"]').disabled).toBe(true);
    expect(pressed('[data-count="2"]')).toBe(true);
    expect(nameInputs()).toHaveLength(2);
    button('[data-kind="cricket"]').click();
    expect(button('[data-count="1"]').disabled).toBe(false);
    expect(pressed('[data-count="2"]')).toBe(true);
  });

  it('garde un nombre de joueurs déjà suffisant', () => {
    navigate('setup');
    button('[data-count="6"]').click();
    button('[data-kind="killer"]').click();
    expect(pressed('[data-count="6"]')).toBe(true);
  });

  it('Killer mémorisé : affiché dès l’ouverture, « 1 » désactivé', () => {
    saveGameKind('killer');
    navigate('setup');
    expect(pressed('[data-kind="killer"]')).toBe(true);
    expect(app.querySelector('.killer-lives')).not.toBeNull();
    expect(button('[data-count="1"]').disabled).toBe(true);
    expect(pressed('[data-count="2"]')).toBe(true);
  });

  it('« Au choix » incomplet au Cricket : sans effet au Killer, de nouveau bloquant au retour', async () => {
    twoPlayers();
    button('[data-mode="custom"]').click();
    const on = app.querySelector<HTMLButtonElement>('.target-chip[aria-pressed="true"]');
    on?.click();
    expect(loadNumbersSettings().custom.length).toBeLessThan(7);
    expect(button('.start-game').disabled).toBe(true);
    expect(startHint().textContent).toBe('Choisissez 7 numéros');

    button('[data-kind="killer"]').click();
    expect(button('.start-game').disabled).toBe(false);
    expect(startHint().hidden).toBe(true);
    expect(startHint().textContent).toBe('');

    button('[data-kind="cricket"]').click();
    expect(button('.start-game').disabled).toBe(true);
    expect(startHint().hidden).toBe(false);
    expect(startHint().textContent).toBe('Choisissez 7 numéros');

    button('[data-kind="killer"]').click();
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(4000);
    expect(startedKiller()).toMatchObject({ players: ['Léa', 'Tom'], log: [] });
  });

  it('« Commencer » annonce les numéros, puis enregistre la partie', async () => {
    saveGameKind('killer');
    threePlayers();
    type(nameInputs()[0], ' Léa ');
    button('[data-lives="3"]').click();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    button('.start-game').click();
    // Écran inerte tout de suite : un second toucher ne tire pas deux fois.
    expect(app.querySelector('.setup')?.hasAttribute('inert')).toBe(true);
    expect(reveal().closest('[inert]')).toBeNull();
    expect(revealTitle()).toBe('Numéros');
    expect([...reveal().querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Léa → 2',
      'Tom → 3',
      'Max → 4',
    ]);
    await vi.advanceTimersByTimeAsync(3999);
    expect(loadGame()).toEqual({ status: 'none' });
    await vi.advanceTimersByTimeAsync(1);
    expect(startedKiller()).toEqual({
      v: 5,
      game: 'killer',
      players: ['Léa', 'Tom', 'Max'],
      numbers: [2, 3, 4],
      settings: { lives: 3, doublesOnly: false },
      log: [],
    });
    expect(loadRecentPlayers()).toEqual(['Léa', 'Tom', 'Max']);
    expect(currentScreen()).not.toBe('setup');
  });

  it('ordre aléatoire d’abord, numéros ensuite, dans l’ordre tiré', async () => {
    saveGameKind('killer');
    threePlayers();
    check(randomOrderBox(), true);
    const sent: string[] = [];
    onPublish((message) => sent.push(message.t === 'draw' ? message.phase : message.t));
    // random() = 0 : ordre [1, 2, 0] → Tom, Max, Léa.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(2600);
    expect(revealTitle()).toBe('Ordre de jeu');
    expect(sent).toEqual(['shuffle', 'reveal']);

    // Le toucher qui ferme l'ordre laisse les numéros affichés, seuls à l'écran, pour 4 secondes.
    reveal().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(app.querySelectorAll('.order-reveal')).toHaveLength(1);
    expect(revealTitle()).toBe('Numéros');
    expect(sent).toEqual(['shuffle', 'reveal', 'numbers']);
    await vi.advanceTimersByTimeAsync(3999);
    expect(revealTitle()).toBe('Numéros');
    expect(loadGame()).toEqual({ status: 'none' });

    reveal().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(startedKiller()).toMatchObject({ players: ['Tom', 'Max', 'Léa'], numbers: [2, 3, 4], log: [] });
  });

  it('double toucher sur « Commencer » : les numéros restent affichés', async () => {
    saveGameKind('killer');
    threePlayers();
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(100);
    // L'écran est inerte : le second toucher tombe sur le panneau.
    reveal().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(revealTitle()).toBe('Numéros');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('double toucher sur l’annonce de l’ordre : les numéros restent affichés', async () => {
    saveGameKind('killer');
    threePlayers();
    check(randomOrderBox(), true);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(3000);
    expect(revealTitle()).toBe('Ordre de jeu');
    reveal().click();
    await vi.advanceTimersByTimeAsync(100);
    reveal().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(revealTitle()).toBe('Numéros');
    expect(loadGame()).toEqual({ status: 'none' });
  });

  it('l’annonce de l’ordre se ferme toujours dès le premier toucher', async () => {
    saveGameKind('killer');
    threePlayers();
    check(randomOrderBox(), true);
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(2500);
    // Avance pas à pas jusqu'à l'ouverture du panneau, pour le toucher aussitôt.
    while (revealTitle() !== 'Ordre de jeu') await vi.advanceTimersByTimeAsync(1);
    expect(revealTitle()).toBe('Ordre de jeu');
    reveal().click();
    await vi.advanceTimersByTimeAsync(0);
    expect(revealTitle()).toBe('Numéros');
  });

  it('Retour pendant l’annonce des numéros : accueil, aucune partie lancée', async () => {
    installCloseWatcher();
    saveGameKind('killer');
    threePlayers();
    button('.start-game').click();
    await vi.advanceTimersByTimeAsync(1000);
    expect(revealTitle()).toBe('Numéros');
    expect(pressBack()).toBe(true);
    expect(currentScreen()).toBe('home');
    await vi.runAllTimersAsync();
    expect(currentScreen()).toBe('home');
    expect(app.querySelector('.order-reveal')).toBeNull();
    expect(loadGame()).toEqual({ status: 'none' });
    expect(loadRecentPlayers()).toEqual([]);
  });
});

describe('écran d’accueil', () => {
  it('ne propose de reprendre que si une partie est sauvegardée', () => {
    navigate('home');
    expect(app.querySelector('.resume-game')).toBeNull();
    expect(app.querySelector('#install-slot')).not.toBeNull();
    expect(app.textContent).toContain(__APP_VERSION__);

    localStorage.setItem('flechettator.game', JSON.stringify({ v: 1, players: ['Léa'], log: [] }));
    navigate('home');
    button('.resume-game').click();
    expect(currentScreen()).toBe('game');
  });

  it('signale une sauvegarde incompatible', () => {
    localStorage.setItem('flechettator.game', JSON.stringify({ v: 999, players: [], log: [] }));
    navigate('home');
    expect(app.querySelector('.notice')).not.toBeNull();
    expect(app.querySelector('.resume-game')).toBeNull();
  });

  it('mène à la préparation', () => {
    navigate('home');
    button('.new-game').click();
    expect(currentScreen()).toBe('setup');
    expect(nameInputs()).toHaveLength(2);
  });
});
