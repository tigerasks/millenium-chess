import { describe, expect, it } from 'vitest';
import { wrapIndex } from '../../../src/ui/parts/duellist-picker';

describe('wrapIndex', () => {
  it('steps forwards and backwards, wrapping at both ends', () => {
    expect(wrapIndex(0, 1, 19)).toBe(1);
    expect(wrapIndex(18, 1, 19)).toBe(0);
    expect(wrapIndex(0, -1, 19)).toBe(18);
    expect(wrapIndex(5, -7, 19)).toBe(17);
  });
});
