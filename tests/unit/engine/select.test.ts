import { describe, expect, it } from 'vitest';
import { seededRandom } from '../../../src/core/random';
import { selectWeakenedMove } from '../../../src/engine/select';
import type { InfoLine } from '../../../src/engine/uci';

const LINES: InfoLine[] = [
  { depth: 5, multipv: 1, score: { type: 'cp', value: 40 }, move: 'e2e4' },
  { depth: 5, multipv: 2, score: { type: 'cp', value: 30 }, move: 'd2d4' },
  { depth: 5, multipv: 3, score: { type: 'cp', value: 10 }, move: 'g1f3' },
  { depth: 5, multipv: 4, score: { type: 'mate', value: -2 }, move: 'f2f3' },
];
const LEGAL = ['e2e4', 'd2d4', 'g1f3', 'f2f3', 'a2a3', 'h2h4'];

describe('selectWeakenedMove', () => {
  it('picks among the top N lines when no random move is rolled', () => {
    const seen = new Set<string>();
    const random = seededRandom(3);
    for (let i = 0; i < 200; i++) {
      const move = selectWeakenedMove({
        lines: LINES,
        legalMoves: LEGAL,
        randomMoveChance: 0,
        pickFromTop: 2,
        random,
      });
      if (move) seen.add(move);
    }
    expect([...seen].sort()).toEqual(['d2d4', 'e2e4']);
  });

  it('plays any legal move when the random chance hits', () => {
    const move = selectWeakenedMove({
      lines: LINES,
      legalMoves: LEGAL,
      randomMoveChance: 1,
      pickFromTop: 1,
      random: () => 0.99,
    });
    expect(move).toBe('h2h4');
  });

  it('ranks mate scores correctly', () => {
    const move = selectWeakenedMove({
      lines: [
        { depth: 3, multipv: 1, score: { type: 'cp', value: 500 }, move: 'e2e4' },
        { depth: 3, multipv: 2, score: { type: 'mate', value: 3 }, move: 'd2d4' },
      ],
      legalMoves: LEGAL,
      randomMoveChance: 0,
      pickFromTop: 1,
      random: () => 0,
    });
    expect(move).toBe('d2d4');
  });

  it('is deterministic for a seed', () => {
    const run = (): (string | null)[] => {
      const random = seededRandom(99);
      return Array.from({ length: 10 }, () =>
        selectWeakenedMove({
          lines: LINES,
          legalMoves: LEGAL,
          randomMoveChance: 0.3,
          pickFromTop: 3,
          random,
        }),
      );
    };
    expect(run()).toEqual(run());
  });

  it('ignores illegal engine lines and handles no legal moves', () => {
    expect(
      selectWeakenedMove({
        lines: [{ depth: 1, multipv: 1, score: { type: 'cp', value: 0 }, move: 'e7e5' }],
        legalMoves: ['a2a3'],
        randomMoveChance: 0,
        pickFromTop: 1,
        random: () => 0,
      }),
    ).toBe('a2a3');
    expect(
      selectWeakenedMove({
        lines: LINES,
        legalMoves: [],
        randomMoveChance: 0,
        pickFromTop: 1,
        random: () => 0,
      }),
    ).toBeNull();
  });
});
