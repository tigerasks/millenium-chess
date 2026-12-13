import { describe, expect, it } from 'vitest';
import { DEFAULT_RANK, RANKS, getRank, isRankId, moveBudgetMs } from '../../../src/core/ranks';

describe('ranks', () => {
  it('matches the product spec table', () => {
    expect(RANKS.map((r) => [r.id, r.name, r.rating])).toEqual([
      [1, 'Hobbyist', 100],
      [2, 'Ghoul', 400],
      [3, 'Rare Hunter', 600],
      [4, 'Duelist', 900],
      [5, 'Finalist', 1200],
      [6, 'Tomb Keeper', 1600],
      [7, 'Millennium Bearer', 2000],
      [8, 'High Priest', 2400],
      [9, 'King of Games', 2800],
      [10, 'Pharaoh', 3200],
    ]);
  });

  it('has ten ranks with Duelist as default', () => {
    expect(RANKS).toHaveLength(10);
    expect(DEFAULT_RANK).toBe(4);
    expect(getRank(DEFAULT_RANK).name).toBe('Duelist');
  });

  it('uses weakened, limited and full methods per the strength table', () => {
    expect(RANKS.slice(0, 5).every((r) => r.engine.method === 'weakened')).toBe(true);
    expect(RANKS.slice(5, 9).every((r) => r.engine.method === 'limited')).toBe(true);
    expect(getRank(10).engine.method).toBe('full');
  });

  it('validates rank ids', () => {
    expect(isRankId(1)).toBe(true);
    expect(isRankId(10)).toBe(true);
    expect(isRankId(0)).toBe(false);
    expect(isRankId('4')).toBe(false);
  });

  describe('moveBudgetMs', () => {
    it('is capped by the rank', () => {
      expect(moveBudgetMs(getRank(10), 600_000, 0)).toBe(2000);
      expect(moveBudgetMs(getRank(6), 600_000, 0)).toBe(800);
    });

    it('scales with the clock and increment', () => {
      expect(moveBudgetMs(getRank(10), 30_000, 0)).toBe(1000);
      expect(moveBudgetMs(getRank(10), 15_000, 1000)).toBe(1300);
    });

    it('never goes below 100 ms', () => {
      expect(moveBudgetMs(getRank(10), 600, 0)).toBe(100);
    });
  });
});
