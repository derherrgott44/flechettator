import { describe, expect, it } from 'vitest';
import { computeKiller, drawKillerNumbers, isKillerHit, ranking } from '../../src/killer/engine';
import type { KillerEntry, KillerSettings } from '../../src/killer/types';
import type { Dart, EndVolley } from '../../src/x01/types';

/** Fléchette sur le numéro `n` avec le multiplicateur `m` (simple par défaut). */
function hit(n: number, m: 1 | 2 | 3 = 1): Dart {
  return { kind: 'dart', segment: n, multiplier: m };
}

const END: EndVolley = { kind: 'end' };
const ALL: KillerSettings = { lives: 5, doublesOnly: false };
const ALL3: KillerSettings = { lives: 3, doublesOnly: false };
const DOUBLES: KillerSettings = { lives: 5, doublesOnly: true };

describe('règles du Killer', () => {
  it("suit l'exemple du cahier", () => {
    const s = computeKiller([8, 15], ALL, [hit(8), hit(15, 2), hit(8)]);
    expect(s.players.map((p) => p.lives)).toEqual([4, 3]);
    expect(s.players[0].killer).toBe(true);
    expect(s).toMatchObject({ current: 1, darts: 0, winner: null });
    expect(s.event).toEqual({ kind: 'hit', player: 0, target: 0, lost: 1, out: false, duel: false });
  });

  it('part de toutes les vies, sans Killer ni événement', () => {
    expect(computeKiller([8, 15], ALL3, [])).toEqual({
      players: [
        { number: 8, lives: 3, killer: false },
        { number: 15, lives: 3, killer: false },
      ],
      current: 0,
      darts: 0,
      eliminated: [],
      winner: null,
      event: null,
    });
  });

  it('devient Killer sans perdre de vie, même sur un triple', () => {
    const s = computeKiller([8, 15], ALL, [hit(8, 3)]);
    expect(s.players[0]).toEqual({ number: 8, lives: 5, killer: true });
    expect(s.event).toEqual({ kind: 'killer', player: 0 });
  });

  it('retire 1, 2 ou 3 vies selon la touche, adversaire Killer ou non', () => {
    const lives = (m: 1 | 2 | 3): number => computeKiller([8, 15], ALL, [hit(8), hit(15, m)]).players[1].lives;
    expect([lives(1), lives(2), lives(3)]).toEqual([4, 3, 2]);
    expect(computeKiller([8, 15], ALL, [END, hit(15), END, hit(8), hit(15, 2)]).players[1]).toMatchObject({
      lives: 3,
      killer: true,
    });
  });

  it('ne descend jamais sous 0 vie et donne la victoire au dernier en vie', () => {
    const s = computeKiller([8, 15], ALL3, [hit(8), hit(15, 2), hit(15, 3)]);
    expect(s.players[1].lives).toBe(0);
    expect(s.event).toEqual({ kind: 'hit', player: 0, target: 1, lost: 1, out: true, duel: false });
    expect(s).toMatchObject({ winner: 0, current: 0, darts: 0, eliminated: [1] });
  });

  it('annonce le duel quand il en reste 2 sur 3 ou plus, et saute les éliminés', () => {
    const s = computeKiller([8, 15, 3], ALL3, [hit(8), hit(15, 3)]);
    expect(s.event).toMatchObject({ out: true, duel: true });
    expect(computeKiller([8, 15, 3], ALL3, [hit(8), hit(15, 3), END]).current).toBe(2);
  });

  it("n'annonce pas le duel tant qu'il reste 3 joueurs, ni à la victoire", () => {
    const log = [hit(8), hit(15, 3)];
    expect(computeKiller([8, 15, 3, 20], ALL3, log).event).toMatchObject({ out: true, duel: false });
    expect(computeKiller([8, 15, 3], ALL3, [...log, hit(3, 3)]).event).toMatchObject({ out: true, duel: false });
  });

  it('laisse continuer la volée de celui qui se touche sans se mettre K.O.', () => {
    const s = computeKiller([8, 15], ALL, [hit(8), hit(8)]);
    expect(s).toMatchObject({ current: 0, darts: 2 });
    expect(s.players[0].lives).toBe(4);
  });

  it("arrête la volée de celui qui s'élimine lui-même", () => {
    const s = computeKiller([8, 15, 3], ALL3, [hit(8), hit(8, 3)]);
    expect(s).toMatchObject({ current: 1, darts: 0, eliminated: [0], winner: null });
    expect(s.event).toEqual({ kind: 'hit', player: 0, target: 0, lost: 3, out: true, duel: true });
  });

  it("à 2 joueurs, s'éliminer soi-même fait gagner l'autre", () => {
    const s = computeKiller([8, 15], ALL3, [hit(8), hit(8, 3)]);
    expect(s).toMatchObject({ winner: 1, current: 1, darts: 0, eliminated: [0] });
    expect(s.event).toEqual({ kind: 'hit', player: 0, target: 0, lost: 3, out: true, duel: false });
    expect(ranking(s)).toEqual([1, 0]);
  });

  it('en « Doubles seulement », ignore simples et triples ; un double retire 1 vie', () => {
    const s = computeKiller([8, 15], DOUBLES, [hit(8), hit(8, 2), hit(15, 3), hit(15, 2)]);
    expect(s.players[1].lives).toBe(4);
    expect(s.darts).toBe(2);
  });

  it('accepte plusieurs Killers à la fois', () => {
    const s = computeKiller([8, 15], ALL, [hit(8), END, hit(15)]);
    expect(s.players.every((p) => p.killer)).toBe(true);
  });
});

describe('tours de jeu', () => {
  it('passe la main après 3 fléchettes, puis revient au premier', () => {
    const volley = [hit(8), hit(15), hit(15)];
    expect(computeKiller([8, 15], ALL, volley.slice(0, 2))).toMatchObject({ current: 0, darts: 2 });
    expect(computeKiller([8, 15], ALL, volley)).toMatchObject({ current: 1, darts: 0 });
    expect(computeKiller([8, 15], ALL, [...volley, hit(15), END])).toMatchObject({ current: 0, darts: 0 });
  });

  it('accepte une fin de volée sans fléchette', () => {
    expect(computeKiller([8, 15, 3], ALL, [END])).toMatchObject({ current: 1, darts: 0, event: null });
    expect(computeKiller([8, 15, 3], ALL, [END, END, END]).current).toBe(0);
  });

  it("saute plusieurs éliminés de suite et garde l'ordre des tours", () => {
    // Le 1er élimine le 2e et le 3e, puis sa volée est complète : la main va au 4e, puis au 5e et au 1er.
    const log: KillerEntry[] = [hit(8), hit(15, 3), hit(3, 3)];
    const current = (more: KillerEntry[]): number => computeKiller([8, 15, 3, 20, 11], ALL3, [...log, ...more]).current;
    expect([current([]), current([END]), current([END, END]), current([END, END, END])]).toEqual([3, 4, 0, 3]);
  });
});

describe('entrées ignorées', () => {
  it("ignore ce que l'écran ne permet pas", () => {
    // Pas Killer sur un adversaire, numéro hors jeu, bull, fléchette invalide.
    expect(computeKiller([8, 15], ALL, [hit(15), hit(20), hit(25), hit(8, 4 as 3)])).toMatchObject({
      current: 0,
      darts: 0,
      event: null,
    });
  });

  it("ignore le numéro d'un éliminé, sans consommer de fléchette", () => {
    const log = [hit(8), hit(15, 3)];
    const s = computeKiller([8, 15, 3], ALL3, log);
    expect(isKillerHit(s, ALL3, hit(15))).toBe(false);
    expect(computeKiller([8, 15, 3], ALL3, [...log, hit(15)])).toEqual(s);
  });

  it('ignore les entrées de type inconnu et garde le dernier événement accepté', () => {
    const log = [hit(8), hit(15)];
    const unknown = [{ kind: 'volley', total: 60 }, {}, hit(20)] as KillerEntry[];
    expect(computeKiller([8, 15], ALL, [...log, ...unknown])).toEqual(computeKiller([8, 15], ALL, log));
  });

  it('ignore tout après la victoire', () => {
    const log = [hit(8), hit(15, 3)];
    const s = computeKiller([8, 15], ALL3, log);
    expect(s.winner).toBe(0);
    expect(computeKiller([8, 15], ALL3, [...log, END, hit(8)])).toEqual(s);
    expect(isKillerHit(s, ALL3, hit(8))).toBe(false);
  });
});

describe('isKillerHit', () => {
  it("n'accepte que son propre numéro tant que le joueur n'est pas Killer", () => {
    const before = computeKiller([8, 15], ALL, []);
    expect([hit(8), hit(15)].map((x) => isKillerHit(before, ALL, x))).toEqual([true, false]);
    const after = computeKiller([8, 15], ALL, [hit(8)]);
    expect([hit(8), hit(15), hit(3)].map((x) => isKillerHit(after, ALL, x))).toEqual([true, true, false]);
  });

  it('exige un double en « Doubles seulement »', () => {
    const s = computeKiller([8, 15], DOUBLES, []);
    expect([hit(8), hit(8, 2), hit(8, 3)].map((x) => isKillerHit(s, DOUBLES, x))).toEqual([false, true, false]);
  });
});

describe('classement et tirage', () => {
  it('classe le gagnant puis du dernier au premier éliminé', () => {
    const s = computeKiller([8, 15, 3], ALL3, [hit(8), hit(15, 3), hit(3, 3)]);
    expect(ranking(s)).toEqual([0, 2, 1]);
    expect(s.eliminated).toEqual([1, 2]);
  });

  it('tire des numéros différents de 1 à 20', () => {
    const n = drawKillerNumbers(6);
    expect(n).toHaveLength(6);
    expect(new Set(n).size).toBe(6);
    expect(n.every((x) => x >= 1 && x <= 20)).toBe(true);
    expect(drawKillerNumbers(20).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('suit le hasard fourni', () => {
    expect(drawKillerNumbers(3, () => 0)).toEqual([2, 3, 4]);
  });
});
