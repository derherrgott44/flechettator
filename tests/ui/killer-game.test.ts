import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KillerEntry, KillerLives, KillerState } from '../../src/killer/types';
import { loadGame, saveKillerGame } from '../../src/storage';
import { onPublish } from '../../src/tv/publish';
import { onKillerVictory, type KillerVictoryContext } from '../../src/ui/killer-game';
import { PLAYER_COLORS } from '../../src/ui/player-colors';
import { currentScreen, navigate } from '../../src/ui/router';

let app: HTMLElement;
/** Heure lue par l'écran (ms), avancée par {@link wait}. */
let clock: number;

beforeEach(() => {
  localStorage.clear();
  clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  document.body.innerHTML = '<main id="app"></main>';
  app = document.querySelector<HTMLElement>('#app')!;
});

afterEach(() => {
  onKillerVictory(null);
  onPublish(null);
  vi.restoreAllMocks();
  delete (navigator as { vibrate?: unknown }).vibrate;
});

interface Options {
  players?: string[];
  numbers?: number[];
  lives?: KillerLives;
  doublesOnly?: boolean;
  log?: KillerEntry[];
}

/** Sauvegarde une partie (par défaut Tom, le 8, contre Léa, le 15, à 5 vies) puis affiche l'écran. */
function start({ players = ['Tom', 'Léa'], numbers = [8, 15], lives = 5, doublesOnly = false, log = [] }: Options = {}) {
  saveKillerGame({ players, numbers, settings: { lives, doublesOnly }, log });
  navigate('game');
}

/** Trois joueurs à 3 vies : un triple élimine d'un coup. */
const TRIO = { players: ['Tom', 'Léa', 'Max'], numbers: [8, 15, 3], lives: 3 as const };
const END: KillerEntry = { kind: 'end' };

function hit(segment: number, multiplier: 1 | 2 | 3 = 1): KillerEntry {
  return { kind: 'dart', segment, multiplier };
}

function row(player: number): HTMLElement {
  return app.querySelector<HTMLElement>(`.killer-row[data-player="${player}"]`)!;
}

function hits(player: number): HTMLButtonElement[] {
  return [...row(player).querySelectorAll<HTMLButtonElement>('button.killer-hit')];
}

function hitButton(player: number, multiplier: 1 | 2 | 3): HTMLButtonElement {
  return row(player).querySelector<HTMLButtonElement>(`button.killer-hit[data-multiplier="${multiplier}"]`)!;
}

/** Grande touche « Devenir Killer » de `player`, `null` si sa ligne ne l'a pas. */
function claim(player: number): HTMLButtonElement | null {
  return row(player).querySelector<HTMLButtonElement>('button.killer-claim');
}

/** Laisse passer le temps où les touches qui viennent d'apparaître sont ignorées. */
function wait(ms = 300): void {
  clock += ms;
}

function button(selector: string): HTMLButtonElement {
  return app.querySelector<HTMLButtonElement>(selector)!;
}

function click(selector: string): void {
  button(selector).click();
}

function turn(): string | null | undefined {
  return app.querySelector('.killer-turn')?.textContent;
}

/** Vies annoncées pour `player` aux lecteurs d'écran. */
function lives(player: number): string | null | undefined {
  return row(player).querySelector('.killer-lives-left')?.getAttribute('aria-label');
}

/** Joueurs dont toutes les touches sont actives. */
function playable(): number[] {
  return [...app.querySelectorAll<HTMLElement>('.killer-row')]
    .map((el) => Number(el.dataset.player))
    .filter((p) => hits(p).length > 0 && hits(p).every((b) => !b.disabled));
}

function flashing(): number[] {
  return [...app.querySelectorAll<HTMLElement>('.flash-a, .flash-b')].map((el) => Number(el.dataset.player));
}

function savedLog() {
  const saved = loadGame();
  if (saved.status !== 'ok') throw new Error('aucune partie sauvegardée');
  return saved.game.log;
}

function spyVibrate() {
  const vibrate = vi.fn();
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
  return vibrate;
}

describe('écran de partie du Killer', () => {
  it('affiche une ligne par joueur : numéro, nom, vies, touches, à sa couleur', () => {
    start({ ...TRIO, lives: 5, log: [hit(8)] });
    expect(app.querySelectorAll('.killer-row')).toHaveLength(3);
    expect(row(1).querySelector('.killer-number')?.textContent).toBe('15');
    expect(row(1).querySelector('.killer-name')?.textContent).toBe('Léa');
    expect(row(1).style.getPropertyValue('--color')).toBe(PLAYER_COLORS[1]);
    expect(row(1).querySelectorAll('.killer-heart')).toHaveLength(5);
    expect(lives(1)).toBe('5 vies');
    expect(hits(1).map((b) => b.textContent)).toEqual(['Simple', 'Double', 'Triple']);
    expect(hits(1).map((b) => b.getAttribute('aria-label'))).toEqual(['Léa, simple', 'Léa, double', 'Léa, triple']);
    expect(row(0).classList).toContain('active');
    expect(row(1).classList).not.toContain('active');
    expect(turn()).toBe('Au tour de Tom');
  });

  it('une seule touche, « Devenir Killer », tant que le joueur actif ne l’est pas', () => {
    start(TRIO);
    expect(claim(0)?.textContent).toBe('Devenir Killer');
    expect(claim(0)?.getAttribute('aria-label')).toBe('Tom, Devenir Killer');
    expect(row(0).classList).not.toContain('is-killer');
    expect(row(0).querySelector('.killer-sign')?.textContent).toBe('');
    expect(app.querySelectorAll('.killer-keys button')).toHaveLength(1);
  });

  it('« Devenir Killer » : montre le signe et les touches de tous, sans rien coûter', () => {
    start(TRIO);
    claim(0)!.click();
    expect(savedLog()).toEqual([hit(8)]);
    expect(claim(0)).toBeNull();
    expect(playable()).toEqual([0, 1, 2]);
    expect(hits(0)).toHaveLength(3);
    expect(row(0).classList).toContain('is-killer');
    expect(row(0).querySelector('.killer-sign')?.textContent).toBe('Killer');
    expect(lives(0)).toBe('3 vies');
  });

  it('ignore un double toucher sur « Devenir Killer »', () => {
    start(TRIO);
    claim(0)!.click();
    wait(299);
    hitButton(0, 2).click();
    expect(savedLog()).toEqual([hit(8)]);
    wait(1);
    hitButton(0, 2).click();
    expect(savedLog()).toEqual([hit(8), hit(8, 2)]);
  });

  it('ignore un double toucher sur la 3e fléchette, qui ferait du suivant un Killer', () => {
    start({ log: [hit(8), hit(15)] });
    hitButton(1, 1).click();
    expect(turn()).toBe('Au tour de Léa');
    claim(1)!.click();
    expect(savedLog()).toHaveLength(3);
    wait();
    claim(1)!.click();
    expect(row(1).classList).toContain('is-killer');
  });

  it('deux fléchettes rapides d’un Killer comptent toutes les deux', () => {
    start({ log: [hit(8)] });
    hitButton(1, 1).click();
    hitButton(1, 1).click();
    expect(savedLog()).toHaveLength(3);
  });

  it('retire les vies de l’adversaire touché, puis les siennes', () => {
    start({ log: [hit(8)] });
    hitButton(1, 2).click();
    expect(lives(1)).toBe('3 vies');
    expect(row(1).querySelectorAll('.killer-heart.lost')).toHaveLength(2);
    hitButton(0, 1).click();
    expect(lives(0)).toBe('4 vies');
    expect(savedLog()).toEqual([hit(8), hit(15, 2), hit(8)]);
  });

  it.each([['Anna', 'd’Anna'], ['Élise', 'd’Élise'], ['Hugo', 'de Hugo'], ['Yann', 'de Yann']])('au tour de : %s', (name, text) => {
    start({ players: [name, 'Léa'] });
    expect(turn()).toBe(`Au tour ${text}`);
  });

  it('accorde « vie » au singulier', () => {
    start({ ...TRIO, log: [hit(8), hit(15, 2)] });
    expect(lives(1)).toBe('1 vie');
  });

  it('« Doubles seulement » : le double rend Killer, puis une touche « Double » par ligne, pour 1 vie', () => {
    start({ doublesOnly: true });
    expect(claim(0)?.textContent).toBe('Double : devenir Killer');
    claim(0)!.click();
    wait();
    expect(hits(0).map((b) => [b.textContent, b.dataset.multiplier])).toEqual([['Double', '2']]);
    expect(hits(1)[0].getAttribute('aria-label')).toBe('Léa, double');
    hitButton(1, 2).click();
    expect(lives(1)).toBe('4 vies');
    expect(savedLog()).toEqual([hit(8, 2), hit(15, 2)]);
  });

  it('passe la main après trois fléchettes', () => {
    start({ log: [hit(8)] });
    hitButton(1, 1).click();
    expect(turn()).toBe('Au tour de Tom');
    hitButton(1, 1).click();
    expect(turn()).toBe('Au tour de Léa');
    expect(row(1).classList).toContain('active');
    expect(row(0).classList).not.toContain('active');
  });

  it('« Joueur suivant » termine la volée et saute les K.O.', () => {
    start({ ...TRIO, log: [hit(8), hit(15, 3)] });
    click('#next-player');
    expect(savedLog()).toEqual([hit(8), hit(15, 3), END]);
    expect(turn()).toBe('Au tour de Max');
  });

  it('élimination : ligne K.O. sans touches ni vies, vibration longue', () => {
    const vibrate = spyVibrate();
    start({ ...TRIO, log: [hit(8)] });
    hitButton(1, 3).click();
    expect(row(1).classList).toContain('out');
    expect(row(1).textContent).toContain('K.O.');
    expect(hits(1)).toEqual([]);
    expect(row(1).querySelector('.killer-lives-left')).toBeNull();
    expect(playable()).toEqual([0, 2]);
    expect(vibrate.mock.calls).toEqual([[200]]);
  });

  it('vibre brièvement pour une touche ordinaire et pour « Joueur suivant »', () => {
    const vibrate = spyVibrate();
    start({ log: [hit(8)] });
    hitButton(1, 1).click();
    click('#next-player');
    expect(vibrate.mock.calls).toEqual([[30], [30]]);
  });

  it('fait clignoter la ligne touchée : la sienne, puis celle de la victime', () => {
    start();
    claim(0)!.click();
    expect(flashing()).toEqual([0]);
    navigate('game');
    hitButton(1, 1).click();
    expect(flashing()).toEqual([1]);
    navigate('game');
    click('#undo');
    expect(flashing()).toEqual([1]);
    click('#next-player');
    expect(flashing()).toEqual([0, 1]);
  });

  it('ignore un second toucher sur un joueur que le premier vient d’éliminer', () => {
    start({ ...TRIO, log: [hit(8)] });
    const key = hitButton(1, 3);
    key.click();
    key.click();
    expect(savedLog()).toHaveLength(2);
    expect(turn()).toBe('Au tour de Tom');
  });

  it('reprend au milieu d’une volée', () => {
    start({ log: [hit(8)] });
    expect(turn()).toBe('Au tour de Tom');
    hitButton(1, 1).click();
    hitButton(1, 1).click();
    expect(turn()).toBe('Au tour de Léa');
  });

  it('rend sa place et ses vies au joueur dont on corrige l’élimination', () => {
    start({ ...TRIO, log: [hit(8), hit(15, 3)] });
    click('#undo');
    expect(row(1).classList).not.toContain('out');
    expect(row(1).textContent).not.toContain('K.O.');
    expect(lives(1)).toBe('3 vies');
    expect(hits(1)).toHaveLength(3);
    click('#next-player');
    expect(turn()).toBe('Au tour de Léa');
  });

  it('Corriger puis Rétablir : journal, télé et boutons suivent', () => {
    start({ log: [hit(8)] });
    const published: boolean[] = [];
    onPublish((message) => {
      if (message.t === 'state') published.push(message.live);
    });
    expect(button('#redo').disabled).toBe(true);
    click('#undo');
    expect(savedLog()).toEqual([]);
    expect(row(0).classList).not.toContain('is-killer');
    expect(button('#undo').disabled).toBe(true);
    click('#redo');
    expect(savedLog()).toEqual([hit(8)]);
    expect(row(0).classList).toContain('is-killer');
    expect(button('#redo').disabled).toBe(true);
    expect(published).toEqual([false, true]);
  });

  it('une nouvelle saisie vide la pile de « Rétablir », pas un toucher ignoré', () => {
    start({ log: [hit(8)] });
    const key = hitButton(1, 1);
    click('#undo');
    wait();
    key.click();
    expect(button('#redo').disabled).toBe(false);
    click('#next-player');
    expect(button('#redo').disabled).toBe(true);
  });

  it('un toucher refusé sur un joueur K.O. garde la pile de « Rétablir »', () => {
    start({ players: ['Tom', 'Léa', 'Max'], numbers: [8, 15, 3], lives: 3, log: [hit(8)] });
    const key = hitButton(1, 3);
    key.click();
    click('#next-player');
    click('#undo');
    key.click();
    expect(savedLog()).toHaveLength(2);
    expect(button('#redo').disabled).toBe(false);
  });

  it('victoire : prévient, bloque les touches, laisse Corriger qui rouvre la partie', () => {
    const spy = vi.fn<(state: KillerState, context: KillerVictoryContext, live: boolean) => void>();
    onKillerVictory(spy);
    start({ lives: 3, log: [hit(8)] });
    expect(spy).not.toHaveBeenCalled();
    hitButton(1, 3).click();
    expect(spy).toHaveBeenCalledTimes(1);
    const [state, context, live] = spy.mock.calls[0];
    expect(state.winner).toBe(0);
    expect(live).toBe(true);
    expect(context.screen).toBe(app.querySelector('.killer'));
    expect(context.players).toEqual(['Tom', 'Léa']);
    expect(context.settings).toEqual({ lives: 3, doublesOnly: false });
    expect(hits(0).every((b) => b.disabled)).toBe(true);
    expect(button('#next-player').disabled).toBe(true);
    expect(button('#undo').disabled).toBe(false);
    expect(turn()).toBe('Victoire !');
    context.undo();
    expect(savedLog()).toEqual([hit(8)]);
    expect(row(1).classList).not.toContain('out');
    expect(button('#next-player').disabled).toBe(false);
    expect(turn()).toBe('Au tour de Tom');
  });

  it('partie déjà gagnée à la reprise : victoire annoncée avec `live` faux', () => {
    const spy = vi.fn();
    onKillerVictory(spy);
    start({ lives: 3, log: [hit(8), hit(15, 3)] });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][2]).toBe(false);
  });

  it('« Quitter » ouvre la fenêtre commune', () => {
    start();
    click('#quit');
    expect(document.querySelector('.dialog')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('#quit-for-later')!.click();
    expect(currentScreen()).toBe('home');
    expect(savedLog()).toEqual([]);
  });

  describe('réactions', () => {
    let played: Element[];
    const animated = (selector: string) => played.filter((el) => el.matches(selector));

    beforeEach(() => {
      played = [];
      Element.prototype.animate = function (this: Element) {
        played.push(this);
        return {} as Animation;
      };
    });

    afterEach(() => {
      delete (Element.prototype as { animate?: unknown }).animate;
      vi.unstubAllGlobals();
    });

    it('la touche appuyée réagit, même « Corriger »', () => {
      start({ log: [hit(8)] });
      const key = hitButton(1, 1);
      key.click();
      expect(played[0]).toBe(key);
      played = [];
      click('#undo');
      expect(played).toEqual([button('#undo')]);
    });

    it('devenir Killer : numéro et touches de tous', () => {
      start(TRIO);
      claim(0)!.click();
      expect(animated('.killer-badge')).toHaveLength(1);
      expect(animated('.killer-hit')).toHaveLength(9);
    });

    it('vies perdues : cœurs perdus et « −2 » sur la ligne de la victime', () => {
      start({ log: [hit(8)] });
      hitButton(1, 2).click();
      expect(animated('.killer-heart')).toEqual([...row(1).querySelectorAll('.killer-heart.lost')]);
      expect(row(1).querySelector('.killer-loss')?.textContent).toBe('−2');
    });

    it('élimination : le tampon « K.O. »', () => {
      start({ ...TRIO, log: [hit(8)] });
      hitButton(1, 3).click();
      expect(animated('.killer-ko')).toHaveLength(1);
    });

    it('« Joueur suivant » : le nom et la ligne du suivant', () => {
      start();
      click('#next-player');
      expect(animated('.killer-turn')).toHaveLength(1);
      expect(animated('.killer-row')).toEqual([row(1)]);
    });

    it('aucune si l’appareil demande de réduire les animations', () => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      start({ log: [hit(8)] });
      hitButton(1, 2).click();
      expect(played).toEqual([]);
      expect(row(1).querySelector('.killer-loss')).toBeNull();
    });
  });
});
