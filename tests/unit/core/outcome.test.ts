import { describe, expect, it } from 'vitest';
import { Game } from '../../../src/core/game';
import {
  agreementOutcome,
  detectBoardOutcome,
  resignationOutcome,
  timeoutOutcome,
} from '../../../src/core/outcome';

function replay(moves: string[]): Game {
  const game = Game.fromMoves(moves);
  if (!game) throw new Error('illegal fixture');
  return game;
}

describe('detectBoardOutcome', () => {
  it('returns null while play continues', () => {
    expect(detectBoardOutcome(new Game())).toBeNull();
  });

  it('detects checkmate', () => {
    const game = replay(['f2f3', 'e7e5', 'g2g4', 'd8h4']);
    expect(detectBoardOutcome(game)).toEqual({ result: '0-1', reason: 'checkmate', winner: 'b' });
  });

  it('detects stalemate', () => {
    const game = new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(detectBoardOutcome(game)).toEqual({ result: '1/2-1/2', reason: 'stalemate' });
  });

  it('detects insufficient material', () => {
    const game = new Game('8/8/4k3/8/8/3NK3/8/8 w - - 0 1');
    expect(detectBoardOutcome(game)?.reason).toBe('insufficient');
  });

  it('detects threefold repetition', () => {
    const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
    const game = replay([...shuffle, ...shuffle]);
    expect(detectBoardOutcome(game)).toEqual({ result: '1/2-1/2', reason: 'threefold' });
  });

  it('detects the fifty-move rule', () => {
    const game = new Game('8/8/4k3/8/8/3RK3/8/8 w - - 99 80');
    expect(detectBoardOutcome(game)).toBeNull();
    game.apply('d3d1');
    expect(detectBoardOutcome(game)).toEqual({ result: '1/2-1/2', reason: 'fifty-move' });
  });
});

describe('timeoutOutcome', () => {
  const cases: [string, string, string][] = [
    ['bare king', '8/8/4k3/8/8/3QK3/8/8 w - - 0 1', 'timeout-vs-insufficient'],
    ['king + bishop', '8/8/4kb2/8/8/3QK3/8/8 w - - 0 1', 'timeout-vs-insufficient'],
    ['king + knight', '8/8/4kn2/8/8/3QK3/8/8 w - - 0 1', 'timeout-vs-insufficient'],
    ['king + two knights', '8/8/3nkn2/8/8/3QK3/8/8 w - - 0 1', 'timeout'],
    ['king + pawn', '8/8/4kp2/8/8/3QK3/8/8 w - - 0 1', 'timeout'],
  ];

  it.each(cases)('White flags vs Black %s', (_label, fen, reason) => {
    const outcome = timeoutOutcome('w', new Game(fen));
    expect(outcome.reason).toBe(reason);
    if (reason === 'timeout') {
      expect(outcome).toEqual({ result: '0-1', reason: 'timeout', winner: 'b' });
    } else {
      expect(outcome.result).toBe('1/2-1/2');
      expect(outcome.winner).toBeUndefined();
    }
  });

  it('Black flagging gives White the win from the start position', () => {
    expect(timeoutOutcome('b', new Game())).toEqual({
      result: '1-0',
      reason: 'timeout',
      winner: 'w',
    });
  });
});

describe('other outcomes', () => {
  it('resignation gives the opponent the win', () => {
    expect(resignationOutcome('b')).toEqual({ result: '1-0', reason: 'resignation', winner: 'w' });
  });

  it('agreement is a draw', () => {
    expect(agreementOutcome()).toEqual({ result: '1/2-1/2', reason: 'agreement' });
  });
});
