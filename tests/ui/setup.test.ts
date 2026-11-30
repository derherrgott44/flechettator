import { beforeEach, describe, expect, it } from 'vitest';
import { loadGame, loadRecentPlayers } from '../../src/storage';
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
