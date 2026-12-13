import { describe, expect, it } from 'vitest';
import { Game, START_FEN, parseUci } from '../../../src/core/game';

describe('parseUci', () => {
  it('parses plain and promotion moves', () => {
    expect(parseUci('e2e4')).toEqual({ from: 'e2', to: 'e4' });
    expect(parseUci('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
  });

  it('rejects malformed input', () => {
    expect(parseUci('e2e9')).toBeNull();
    expect(parseUci('e7e8k')).toBeNull();
    expect(parseUci('')).toBeNull();
  });
});

describe('Game', () => {
  it('starts from the standard position with White to move', () => {
    const game = new Game();
    expect(game.fen).toBe(START_FEN);
    expect(game.turn).toBe('w');
    expect(game.pieces()).toHaveLength(32);
  });

  it('lists legal targets from a square', () => {
    const game = new Game();
    expect(
      game
        .legalTargets('e2')
        .map((t) => t.to)
        .sort(),
    ).toEqual(['e3', 'e4']);
    expect(game.legalTargets('e1')).toEqual([]);
  });

  it('applies legal moves with SAN and UCI history', () => {
    const game = new Game();
    expect(game.apply('e2e4')?.san).toBe('e4');
    expect(game.apply('e7e5')?.san).toBe('e5');
    expect(game.apply('g1f3')?.san).toBe('Nf3');
    expect(game.movesUci).toEqual(['e2e4', 'e7e5', 'g1f3']);
    expect(game.history.map((r) => r.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(game.turn).toBe('b');
  });

  it('rejects illegal and malformed moves without changing state', () => {
    const game = new Game();
    expect(game.apply('e2e5')).toBeNull();
    expect(game.apply('e7e5')).toBeNull();
    expect(game.apply('nonsense')).toBeNull();
    expect(game.fen).toBe(START_FEN);
    expect(game.plyCount).toBe(0);
  });

  it('undoes moves', () => {
    const game = new Game();
    game.apply('e2e4');
    expect(game.undo()?.uci).toBe('e2e4');
    expect(game.fen).toBe(START_FEN);
    expect(game.undo()).toBeNull();
  });

  it('allows castling on both sides', () => {
    const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
    const kingside = new Game(fen).apply('e1g1');
    expect(kingside?.san).toBe('O-O');
    expect(kingside?.isCastle).toBe(true);
    const queenside = new Game(fen).apply('e1c1');
    expect(queenside?.san).toBe('O-O-O');
  });

  it('forbids castling through check', () => {
    const game = new Game('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(game.apply('e1g1')).toBeNull();
    expect(game.apply('e1c1')?.san).toBe('O-O-O');
  });

  it('allows en passant', () => {
    const game = Game.fromMoves(['e2e4', 'a7a6', 'e4e5', 'd7d5']);
    const move = game?.apply('e5d6');
    expect(move?.isEnPassant).toBe(true);
    expect(move?.isCapture).toBe(true);
    expect(move?.captured).toBe('p');
    expect(game?.pieceAt('d5')).toBeUndefined();
  });

  it('handles promotion to each piece', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
    expect(new Game(fen).isPromotion('a7', 'a8')).toBe(true);
    for (const piece of ['q', 'r', 'b', 'n'] as const) {
      const game = new Game(fen);
      const move = game.apply(`a7a8${piece}`);
      expect(move?.promotion).toBe(piece);
      expect(game.pieceAt('a8')).toEqual({ color: 'w', type: piece });
    }
    expect(new Game(fen).apply('a7a8')).toBeNull();
  });

  it('marks checks and checkmates on records', () => {
    const game = Game.fromMoves(['f2f3', 'e7e5', 'g2g4']);
    const mate = game?.apply('d8h4');
    expect(mate?.san).toBe('Qh4#');
    expect(mate?.isCheck).toBe(true);
    expect(mate?.isCheckmate).toBe(true);
  });

  it('replays move lists and rejects illegal ones', () => {
    expect(Game.fromMoves(['e2e4', 'e7e5'])?.plyCount).toBe(2);
    expect(Game.fromMoves(['e2e4', 'e2e4'])).toBeNull();
    expect(Game.fromMoves([], 'not a fen')).toBeNull();
  });

  it('finds kings', () => {
    const game = new Game();
    expect(game.kingSquare('w')).toBe('e1');
    expect(game.kingSquare('b')).toBe('e8');
  });
});
