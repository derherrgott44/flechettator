import { beforeEach, describe, expect, it } from 'vitest';
import { classicNumbers } from '../../src/cricket/numbers';
import { loadGame, saveKillerGame, saveGame, saveX01Game } from '../../src/storage';
import { navigate } from '../../src/ui/router';
import { type RulesGame, rulesButton } from '../../src/ui/rules';

const PLAYERS = ['Tom', 'Léa'];
const dialog = (): HTMLElement | null => document.querySelector('.dialog');
const click = (selector: string): void => document.querySelector<HTMLElement>(selector)!.click();

/** Ouvre les règles de `game` et renvoie le titre, le but et les phrases. */
function open(game: RulesGame): { title: string; goal: string; text: string } {
  rulesButton(() => game).click();
  const el = dialog()!;
  const result = {
    title: el.querySelector('h2')!.textContent!,
    goal: el.querySelector('.rules-goal')!.textContent!,
    text: [...el.querySelectorAll('.rules li > span')].map((s) => s.textContent).join('\n'),
  };
  click('#close-rules');
  return result;
}

const x01 = (doubleIn: boolean, doubleOut: boolean): string =>
  open({ game: 'x01', settings: { start: 301, doubleIn, doubleOut } }).text;

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '<main id="app"></main>';
});

describe('règles du jeu', () => {
  it('301 / 501 : suivent l’entrée et la sortie double', () => {
    expect(x01(false, false)).not.toMatch(/double|reste 1/);
    expect(x01(true, false)).toContain('Pour commencer');
    expect(x01(false, true)).toContain('La dernière fléchette doit être un double');
    expect(x01(false, true)).toContain('il reste 1');
  });

  it('Cricket : Standard, Cut Throat et solo', () => {
    expect(open({ game: 'cricket', variant: 'standard', solo: false, handicap: false }).goal).toContain('mener au score');
    const low = open({ game: 'cricket', variant: 'cutthroat', solo: false, handicap: false });
    expect(low.title).toBe('Cut Throat');
    expect(low.goal).toContain('le plus bas');
    expect(low.text).toContain('donne ses points à ceux');
    expect(open({ game: 'cricket', variant: 'standard', solo: true, handicap: false }).text).not.toMatch(/score|autres/);
  });

  it('Tour de l’horloge : règle de base, plus vite, bulle', () => {
    const base = open({ game: 'clock', settings: { fast: false, bull: false } });
    expect(base.title).toBe('Tour de l’horloge');
    expect(base.text).toContain('compte comme un simple');
    expect(base.text).not.toContain('bulle');
    const all = open({ game: 'clock', settings: { fast: true, bull: true } });
    expect(all.goal).toContain('puis la bulle');
    expect(all.text).toContain('un triple de 3');
    expect(all.text).not.toContain('dépassant');
  });

  it('Killer : nombre de vies, et doubles seulement', () => {
    expect(open({ game: 'killer', settings: { lives: 5, doublesOnly: false } }).text).toContain('1, 2 ou 3 vies');
    expect(open({ game: 'killer', settings: { lives: 5, doublesOnly: true } }).text).not.toMatch(/simple|triple/);
    rulesButton(() => ({ game: 'killer', settings: { lives: 3, doublesOnly: true } })).click();
    const drawings = [...document.querySelectorAll('.rule-drawing')];
    expect(drawings[1].querySelectorAll('.killer-heart')).toHaveLength(3);
    expect(drawings[1].querySelectorAll('.lost')).toHaveLength(1);
    click('#close-rules');
  });

  it('préparation : les règles du jeu choisi', () => {
    navigate('setup');
    for (const [kind, title] of [['killer', 'Killer'], ['cricket', 'Cricket'], ['x01', '301 / 501']]) {
      click(`[data-kind="${kind}"]`);
      click('#rules');
      expect(dialog()!.querySelector('h2')!.textContent).toBe(title);
      click('#close-rules');
      expect(dialog()).toBeNull();
    }
  });

  it.each([
    ['Cricket', () => saveGame({ players: PLAYERS, log: [], numbers: classicNumbers() })],
    ['301 / 501', () => saveX01Game({ players: PLAYERS, settings: { start: 301, doubleIn: false, doubleOut: true }, log: [] })],
    ['Killer', () => saveKillerGame({ players: PLAYERS, numbers: [8, 15], settings: { lives: 5, doublesOnly: false }, log: [] })],
  ])('pendant une partie (%s) : s’ouvrent et se ferment sans rien changer', (title, save) => {
    save();
    const before = loadGame();
    navigate('game');
    click('#rules');
    expect(dialog()!.querySelector('h2')!.textContent).toBe(title);
    click('#close-rules');
    expect(dialog()).toBeNull();
    expect(document.querySelector('.game-actions')).not.toBeNull();
    expect(loadGame()).toEqual(before);
  });
});
