import { describe, expect, it } from 'vitest';
import { pickRandom, randomInt, seededRandom } from '../../../src/core/random';

describe('seededRandom', () => {
  it('is deterministic per seed', () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    const seqA = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(seqA);
    expect(seededRandom(43)()).not.toBe(seqA[0]);
  });

  it('stays within [0, 1)', () => {
    const random = seededRandom(7);
    for (let i = 0; i < 1000; i++) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('helpers', () => {
  it('randomInt covers the inclusive range', () => {
    expect(randomInt(() => 0, 400, 1200)).toBe(400);
    expect(randomInt(() => 0.999999, 400, 1200)).toBe(1200);
  });

  it('pickRandom handles empty and bounds', () => {
    expect(pickRandom(() => 0.5, [])).toBeUndefined();
    expect(pickRandom(() => 0, ['a', 'b'])).toBe('a');
    expect(pickRandom(() => 0.99, ['a', 'b'])).toBe('b');
  });
});
