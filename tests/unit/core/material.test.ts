import { describe, expect, it } from 'vitest';
import { Game } from '../../../src/core/game';
import { capturedPieces, materialBalance, materialLead } from '../../../src/core/material';

function replay(moves: string[], fen?: string): Game {
  const game = Game.fromMoves(moves, fen);
  if (!game) throw new Error('illegal fixture');
  return game;
}

describe('material', () => {
  it('is level at the start', () => {
    const game = new Game();
    expect(capturedPieces(game.history)).toEqual({ w: [], b: [] });
    expect(materialBalance(game.pieces())).toBe(0);
    expect(materialLead(game.pieces())).toBeNull();
  });

  it('lists captures by the capturing side', () => {
    // 1. e4 d5 2. exd5 Qxd5 3. Nc3 Qxa2 4. Rxa2
    const game = replay(['e2e4', 'd7d5', 'e4d5', 'd8d5', 'b1c3', 'd5a2', 'a1a2']);
    expect(capturedPieces(game.history)).toEqual({ w: ['q', 'p'], b: ['p', 'p'] });
    expect(materialLead(game.pieces())).toEqual({ color: 'w', amount: 8 });
  });

  it('records a capture made while promoting', () => {
    const game = replay(['b2a1q'], '4k3/8/8/8/8/8/1p6/RN2K3 b - - 0 1');
    expect(capturedPieces(game.history)).toEqual({ w: [], b: ['r'] });
  });

  it('counts promoted material on the board', () => {
    const game = new Game('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(materialLead(game.pieces())).toEqual({ color: 'w', amount: 1 });
    game.apply('a7a8q');
    expect(materialLead(game.pieces())).toEqual({ color: 'w', amount: 9 });
  });

  it('reports a lead for Black', () => {
    const game = replay(['e2e4', 'd7d5', 'g1f3', 'd5e4']);
    expect(materialLead(game.pieces())).toEqual({ color: 'b', amount: 1 });
  });
});
