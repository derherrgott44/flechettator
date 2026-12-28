import { describe, expect, it } from 'vitest';
import { MAX_PLAYERS } from '../../src/storage';
import { PLAYER_COLORS } from '../../src/ui/player-colors';

describe('PLAYER_COLORS', () => {
  it('une couleur différente pour chacun des 6 joueurs', () => {
    expect(PLAYER_COLORS).toHaveLength(MAX_PLAYERS);
    expect(new Set(PLAYER_COLORS).size).toBe(6);
  });

  it('dans l’ordre de jeu : rouge, bleu, orange, vert, puis violet et rose', () => {
    expect(PLAYER_COLORS.slice(0, 4)).toEqual(['#ff5a68', '#4da3ff', '#ffb52e', '#3ecf8e']);
    expect(PLAYER_COLORS.slice(4)).toEqual(['#b98cff', '#f27fc8']);
  });
});
