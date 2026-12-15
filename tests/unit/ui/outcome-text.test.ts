import { describe, expect, it } from 'vitest';
import { DEFAULT_MATCH } from '../helpers/match';
import type { GameConfig } from '../../../src/core/types';
import { describeOutcome, sideNames } from '../../../src/ui/parts/outcome-text';

const LOCAL: GameConfig = {
  mode: 'local',
  ...DEFAULT_MATCH,
  timeControl: { baseMinutes: 10, incrementSeconds: 0 },
  local: { orientation: 'pass-and-play' },
};

const COMPUTER: GameConfig = {
  mode: 'computer',
  ...DEFAULT_MATCH,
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

  it('uses duellist names, adding colours in a mirror match', () => {
    const win = { result: '1-0', reason: 'resignation', winner: 'w' } as const;
    expect(describeOutcome(win, LOCAL, { w: 'Kaiba', b: 'Mai' }).headline).toBe('Kaiba wins');
    expect(describeOutcome(win, LOCAL, { w: 'Kaiba', b: 'Kaiba' }).headline).toBe(
      'Kaiba (White) wins',
    );
    expect(sideNames({ w: 'Mai', b: 'Mai' })).toEqual({ w: 'Mai (White)', b: 'Mai (Black)' });
    expect(sideNames({ w: 'Mai', b: 'Anzu' })).toEqual({ w: 'Mai', b: 'Anzu' });
  });
});
