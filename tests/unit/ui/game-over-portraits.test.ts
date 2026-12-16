import { describe, expect, it } from 'vitest';
import { moodFor } from '../../../src/ui/parts/game-over-portraits';

describe('moodFor (FR-20)', () => {
  it('makes the winner happy and the loser upset', () => {
    const outcome = { result: '1-0', reason: 'checkmate', winner: 'w' } as const;
    expect(moodFor('w', outcome)).toBe('happy');
    expect(moodFor('b', outcome)).toBe('upset');
  });

  it('leaves both sides of a draw upset', () => {
    const outcome = { result: '1/2-1/2', reason: 'stalemate' } as const;
    expect(moodFor('w', outcome)).toBe('upset');
    expect(moodFor('b', outcome)).toBe('upset');
  });
});
