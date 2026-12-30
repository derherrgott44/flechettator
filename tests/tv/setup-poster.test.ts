import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TV_PROTOCOL, type SetupMessage } from '../../src/tv/protocol';
import { createTvScreen, type TvScreen } from '../../src/tv/screens';
import { fakeCanvas } from './fake-canvas';

let root: HTMLElement;
let tv: TvScreen;

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 5, 1) });
  fakeCanvas();
  document.documentElement.className = '';
  document.body.innerHTML = '<main></main>';
  root = document.querySelector('main')!;
  tv = createTvScreen(root);
  tv.setCode('482915');
  tv.setLink('connected');
  state();
});

afterEach(() => {
  document.documentElement.className = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function state(noel = false): void {
  tv.show({ t: 'state', v: TV_PROTOCOL, game: null, live: false, noel });
}

function setup(players: string[], change: Partial<SetupMessage> = {}): void {
  tv.setup({ t: 'setup', kind: 'x01', options: ['Départ 501', 'Sortie double'], players, ...change });
}

const texts = (selector: string) => [...root.querySelectorAll(selector)].map((el) => el.textContent);
const poster = () => root.querySelector('.tv-setup');
/** Carte qui porte `name`. */
const card = (name: string) =>
  [...root.querySelectorAll<HTMLElement>('.tv-setup-card')].find((el) => el.textContent === name)!;

describe('affiche de la prochaine partie', () => {
  it('jeu choisi, réglages et joueurs ; un nom pas encore saisi est annoncé', () => {
    setup(['Léa', '']);
    expect(texts('.tv-setup-game')).toEqual(['301 / 501', 'Cricket', 'Killer', 'Horloge']);
    expect(texts('.tv-setup-game.on')).toEqual(['301 / 501']);
    expect(texts('.tv-tag')).toEqual(['Départ 501', 'Sortie double']);
    expect(texts('.tv-setup-name')).toEqual(['Léa', 'Joueur 2']);
    expect(card('Joueur 2').classList.contains('empty')).toBe(true);
    expect(card('Léa').classList.contains('empty')).toBe(false);
  });

  it('mise à jour sur place : seul le réglage changé s’anime', () => {
    setup(['Léa', 'Tom']);
    const before = poster();
    setup(['Léa', 'Tom'], { options: ['Départ 301', 'Sortie double'] });
    expect(poster()).toBe(before);
    expect(texts('.tv-tag.new')).toEqual(['Départ 301']);
    setup(['Léa', 'Tom'], { kind: 'killer' });
    expect(texts('.tv-setup-game.on')).toEqual(['Killer']);
    expect(root.querySelector<HTMLElement>('.tv-setup-light')!.style.getPropertyValue('--at')).toBe('2');
  });

  it('ordre changé : chaque carte suit son joueur et prend la couleur de sa place', () => {
    setup(['Léa', 'Tom', '']);
    const [lea, tom, empty] = [card('Léa'), card('Tom'), card('Joueur 3')];
    const place = lea.style.transform;
    setup(['Tom', '', 'Léa']);
    expect([card('Léa'), card('Tom'), card('Joueur 2')]).toEqual([lea, tom, empty]);
    expect(card('Léa')).toBe(lea);
    expect(card('Tom')).toBe(tom);
    expect(tom.style.transform).toBe(place);
    expect(tom.style.getPropertyValue('--color')).toBe('#ff5a68');
  });

  it('nom en cours de frappe : la carte reste ; joueurs ajoutés ou retirés', () => {
    setup(['L', 'Tom']);
    const lea = card('L');
    setup(['Lé', 'Tom']);
    expect(card('Lé')).toBe(lea);
    setup(['Lé', 'Tom', '', '', '', '']);
    expect(texts('.tv-setup-name')).toHaveLength(6);
    setup(['Lé']);
    expect(texts('.tv-setup-name')).toEqual(['Lé']);
    expect(card('Lé')).toBe(lea);
  });

  it('remplacée par le message d’attente, le tirage ou les numéros', () => {
    setup(['Léa', 'Tom']);
    state();
    expect(poster()).toBeNull();
    expect(root.querySelector('.tv-notice')).not.toBeNull();
    setup(['Léa', 'Tom']);
    tv.draw({ t: 'draw', players: ['Léa', 'Tom'], order: [1, 0], phase: 'reveal' });
    expect(poster()).toBeNull();
    setup(['Léa', 'Tom']);
    expect(root.querySelector('.tv-draw')).toBeNull();
    tv.numbers({ t: 'numbers', players: ['Léa', 'Tom'], numbers: [8, 15], settings: { lives: 5, doublesOnly: false } });
    expect(poster()).toBeNull();
    expect(root.querySelector('.tv-killer')).not.toBeNull();
  });

  it('liaison perdue : le code ; retour du même téléphone : l’affiche ; un autre : jamais', () => {
    setup(['Léa', 'Tom']);
    tv.setLink('lost');
    expect(texts('.tv-code')).toEqual(['482915']);
    tv.setLink('connected');
    expect(texts('.tv-setup-name')).toEqual(['Léa', 'Tom']);
    tv.setLink('waiting');
    tv.setLink('connected');
    expect(poster()).toBeNull();
  });

  it('thème de Noël : neige sur chaque jeu, bonnet sur celui choisi, flocons derrière', () => {
    setup(['Léa', 'Tom']);
    expect(root.querySelector('.tv-snowcap, .tv-hat')).toBeNull();
    state(true);
    setup(['Léa', 'Tom']);
    expect(root.querySelectorAll('.tv-setup-game > .tv-snowcap')).toHaveLength(4);
    // Bonnet après les jeux : il passe devant leur neige.
    expect(root.querySelector('.tv-setup-games')!.lastElementChild!.querySelector('.tv-hat')).not.toBeNull();
    expect(root.querySelectorAll('.tv-setup-light > .tv-hat')).toHaveLength(1);
    expect(root.querySelector('.tv')!.firstElementChild!.matches('.tv-noel:not(.still)')).toBe(true);
  });
});
