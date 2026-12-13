import { describe, expect, it } from 'vitest';
import type { GameConfig } from '../../../src/core/types';
import { describeOutcome } from '../../../src/ui/parts/outcome-text';

const LOCAL: GameConfig = {
  mode: 'local',
  timeControl: { baseMinutes: 10, incrementSeconds: 0 },
  local: { orientation: 'pass-and-play' },
};

const COMPUTER: GameConfig = {
  mode: 'computer',
  timeControl: { baseMinutes: 10, incrementSeconds: 0 },
  computer: { rank: 4, humanColor: 'b', colourChoice: 'b' },
};

describe('describeOutcome', () => {
  it('names the winning side in local games', () => {
    expect(describeOutcome({ result: '0-1', reason: 'checkmate', winner: 'b' }, LOCAL)).toEqual({
      headline: 'Marik wins',
      reason: 'by checkmate',
    });
    expect(describeOutcome({ result: '1-0', reason: 'timeout', winner: 'w' }, LOCAL)).toEqual({
      headline: 'Yugi wins',
      reason: 'on time',
    });
  });

  it('speaks to the human in computer games', () => {
    expect(
      describeOutcome({ result: '0-1', reason: 'resignation', winner: 'b' }, COMPUTER),
    ).toEqual({ headline: 'You win', reason: 'by resignation' });
    expect(describeOutcome({ result: '1-0', reason: 'checkmate', winner: 'w' }, COMPUTER)).toEqual({
      headline: 'You lose',
      reason: 'by checkmate',
    });
  });

  it('describes draws', () => {
    expect(
      describeOutcome({ result: '1/2-1/2', reason: 'timeout-vs-insufficient' }, LOCAL),
    ).toEqual({ headline: 'Draw', reason: 'timeout vs insufficient material' });
    expect(describeOutcome({ result: '1/2-1/2', reason: 'fifty-move' }, COMPUTER).reason).toBe(
      'by the fifty-move rule',
    );
  });
});
