import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadGame, loadRecentPlayers, saveGame } from '../../src/storage';
import { currentScreen, navigate } from '../../src/ui/router';

let app: HTMLElement;

beforeEach(() => {
  localStorage.clear();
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

    button('.start-game').click();
    expect(loadGame()).toEqual({
      status: 'ok',
      game: { v: 1, players: ['Tom', 'Léa', 'J3'], log: [] },
    });
    expect(currentScreen()).toBe('game');
    // Seuls les noms saisis sont mémorisés, pas « J3 ».
    expect(loadRecentPlayers()).toEqual(['Tom', 'Léa', 'Zoé']);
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
    saveGame({ players: ['Zoé', 'Tom'], log: [{ player: 0, target: 20 }] });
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
    expect(app.querySelector('.hint')).toBeNull();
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

describe('ordre aléatoire', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mélange les joueurs en jeu sans toucher aux champs au-delà du nombre choisi', () => {
    navigate('setup');
    button('[data-count="4"]').click();
    ['Léa', 'Tom', 'Max', 'Zoé'].forEach((name, i) => type(nameInputs()[i], name));
    button('[data-count="3"]').click();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const shuffle = button('.shuffle');
    expect(shuffle.textContent).toBe('🎲 Ordre aléatoire');
    shuffle.click();
    expect(nameInputs().map((i) => i.value)).toEqual(['Tom', 'Max', 'Léa']);
    button('[data-count="4"]').click();
    expect(nameInputs().map((i) => i.value)).toEqual(['Tom', 'Max', 'Léa', 'Zoé']);
  });

  it('lance la partie dans l’ordre affiché', () => {
    navigate('setup');
    type(nameInputs()[0], 'Léa');
    type(nameInputs()[1], 'Tom');
    vi.spyOn(Math, 'random').mockReturnValue(0);
    button('.shuffle').click();
    button('.start-game').click();
    expect(loadGame()).toEqual({ status: 'ok', game: { v: 1, players: ['Tom', 'Léa'], log: [] } });
  });

  it('est désactivé avec un seul joueur', () => {
    navigate('setup');
    button('[data-count="1"]').click();
    expect(button('.shuffle').disabled).toBe(true);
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
