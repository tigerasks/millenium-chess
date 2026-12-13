import { describe, expect, it } from 'vitest';
import { formatClock } from '../../../src/ui/parts/clock-format';

describe('formatClock', () => {
  it.each([
    [600_000, '10:00'],
    [62_000, '1:02'],
    [59_999, '0:59'],
    [10_000, '0:10'],
    [10_800_000, '180:00'],
  ])('formats %i ms as %s', (ms, text) => {
    expect(formatClock(ms)).toBe(text);
  });

  it.each([
    [9_999, '9.9'],
    [9_400, '9.4'],
    [50, '0.0'],
    [0, '0.0'],
    [-20, '0.0'],
  ])('shows tenths below ten seconds: %i ms as %s', (ms, text) => {
    expect(formatClock(ms)).toBe(text);
  });
});
