import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadTvCode, saveTvCode, saveX01Game } from '../../src/storage';
import { initTvLink, setTv, tvStatus } from '../../src/tv/link';
import { navigate } from '../../src/ui/router';
import { FakeChannel, FakeTransport } from '../tv/fake-transport';

const CODE = '482915';
const NOT_FOUND = 'Écran introuvable. Vérifiez le code et que les deux appareils sont sur le même Wi-Fi, ou relancez le navigateur de l’écran.';

let transport: FakeTransport;

const attempt = () => transport.connects.at(-1)!;
const button = () => document.querySelector<HTMLButtonElement>('.tv-link')!;
const dialog = () => document.querySelector<HTMLElement>('.dialog');
const input = () => document.querySelector<HTMLInputElement>('.tv-code-input')!;
const status = () => document.querySelector('.tv-code-status')!.textContent;

function start(code: string | null = null): void {
  saveTvCode(code);
  initTvLink(transport);
  navigate('home');
}

function open(): FakeChannel {
  const channel = new FakeChannel();
  attempt().on.open(channel);
  return channel;
}

function type(value: string): void {
  input().value = value;
  input().dispatchEvent(new Event('input', { bubbles: true }));
}

function click(id: string): void {
  document.querySelector<HTMLButtonElement>(id)!.click();
}

function pressEnter(): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  input().dispatchEvent(event);
  return event;
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
  transport = new FakeTransport();
});

afterEach(() => {
  setTv(null);
  vi.useRealTimers();
});

describe('bouton de l’accueil', () => {
  it('trois libellés, suivis en direct', () => {
    start();
    expect(button().textContent).toBe('Connecter un écran');
    start(CODE);
    expect(button().textContent).toBe('Écran : connexion…');
    attempt().on.error('not-found');
    expect(button().textContent).toBe('Écran : connexion…');
    vi.advanceTimersByTime(2000);
    const tv = open();
    expect(button().textContent).toBe('Écran connecté');
    tv.receive({ t: 'replaced' });
    expect(button().textContent).toBe('Connecter un écran');
  });

  it('retour à l’accueil : libellé à jour', () => {
    start(CODE);
    navigate('setup');
    open();
    navigate('home');
    expect(button().textContent).toBe('Écran connecté');
  });

  it('rien sur l’écran de partie, dans aucun état', () => {
    saveX01Game({ players: ['Léa'], settings: { start: 501, doubleIn: false, doubleOut: true }, log: [] });
    start(CODE);
    navigate('game');
    const app = document.querySelector('#app')!;
    const before = app.innerHTML;
    const unchanged = (): void => {
      expect(app.innerHTML).toBe(before);
      expect(document.body.children).toHaveLength(1);
    };
    setTv(CODE);
    unchanged();
    attempt().on.error('not-found');
    expect(tvStatus()).toBe('not-found');
    unchanged();
    vi.advanceTimersByTime(2000);
    const tv = open();
    unchanged();
    tv.receive({ t: 'replaced' });
    unchanged();
    setTv(null);
    unchanged();
    expect(app.textContent).not.toMatch(/télé/i);
  });
});

describe('fenêtre du code', () => {
  it('première fois : champ vide actif, sans « Oublier »', () => {
    start();
    button().click();
    expect(document.activeElement).toBe(input());
    expect(input().value).toBe('');
    expect(input().inputMode).toBe('numeric');
    expect(document.querySelector('#tv-forget')).toBeNull();
    click('#tv-close');
    expect(dialog()).toBeNull();
    expect(transport.connects).toEqual([]);
  });

  it('code incomplet refusé', () => {
    start();
    button().click();
    type('4829');
    click('#tv-validate');
    expect(status()).toBe('Saisissez les 6 chiffres affichés par l’écran');
    expect(transport.connects).toEqual([]);
    expect(loadTvCode()).toBeNull();
  });

  it('seuls les 6 premiers chiffres sont gardés', () => {
    start();
    button().click();
    type('482 9a157');
    expect(input().value).toBe('482915');
  });

  it('code validé : mémorisé aussitôt, fenêtre fermée une fois relié', () => {
    start();
    button().click();
    type(CODE);
    pressEnter();
    expect(loadTvCode()).toBe(CODE);
    expect(status()).toBe('Écran : connexion…');
    open();
    expect(dialog()).toBeNull();
    expect(button().textContent).toBe('Écran connecté');
  });

  it('télé introuvable : message, puis autre code', () => {
    start();
    button().click();
    type('111111');
    click('#tv-validate');
    attempt().on.error('not-found');
    expect(status()).toBe(NOT_FOUND);
    type(CODE);
    click('#tv-validate');
    expect(status()).toBe('Écran : connexion…');
    expect(attempt().code).toBe(CODE);
  });

  it('tentative automatique infructueuse : pas de message', () => {
    start(CODE);
    button().click();
    attempt().on.error('not-found');
    expect(status()).toBe('Écran : connexion…');
  });

  it('télé enregistrée : code affiché, changement possible', () => {
    start(CODE);
    const tv = open();
    button().click();
    expect(input().value).toBe(CODE);
    expect(status()).toBe('Écran connecté');
    type('111222');
    click('#tv-validate');
    expect(tv.closed).toBe(true);
    expect(attempt().code).toBe('111222');
  });

  it('même code alors que la télé est reliée : liaison gardée', () => {
    start(CODE);
    const tv = open();
    button().click();
    click('#tv-validate');
    expect(dialog()).toBeNull();
    expect(tv.closed).toBe(false);
    expect(transport.connects).toHaveLength(1);
  });

  it('oublier la télé', () => {
    start(CODE);
    open();
    button().click();
    click('#tv-forget');
    expect(dialog()).toBeNull();
    expect(loadTvCode()).toBeNull();
    expect(button().textContent).toBe('Connecter un écran');
  });

  it('Entrée sur le code déjà relié : la touche ne presse pas aussi le bouton de l’accueil', () => {
    start(CODE);
    open();
    button().focus();
    button().click();
    input().focus();
    const event = pressEnter();
    expect(dialog()).toBeNull();
    expect(document.activeElement).toBe(button());
    // Sans cela, le navigateur « clique » le bouton qui vient de reprendre le focus.
    expect(event.defaultPrevented).toBe(true);
  });

  it('un autre téléphone a pris la main : toucher le bouton relie de nouveau, fenêtre laissée ouverte', () => {
    start(CODE);
    open().receive({ t: 'replaced' });
    button().click();
    expect(transport.connects).toHaveLength(2);
    expect(status()).toBe('Écran : connexion…');
    open();
    expect(status()).toBe('Écran connecté');
    type('111222');
    click('#tv-validate');
    expect(attempt().code).toBe('111222');
    open();
    expect(dialog()).toBeNull();
  });

  it('fermée pendant une tentative : la suite n’y touche plus', () => {
    start();
    button().click();
    type(CODE);
    click('#tv-validate');
    click('#tv-close');
    open();
    expect(dialog()).toBeNull();
    expect(button().textContent).toBe('Écran connecté');
  });
});
