import { describe, expect, it } from 'vitest';
import { Clock, baseTimeMs, incrementMs } from '../../../src/core/clock';

const TEN_MIN = 600_000;

describe('Clock', () => {
  it('converts time controls', () => {
    expect(baseTimeMs({ baseMinutes: 10, incrementSeconds: 0 })).toBe(TEN_MIN);
    expect(incrementMs({ baseMinutes: 1, incrementSeconds: 2 })).toBe(2000);
  });

  it('runs no clock until started', () => {
    const clock = Clock.fromTimeControl({ baseMinutes: 10, incrementSeconds: 0 });
    expect(clock.running).toBeNull();
    expect(clock.snapshot(50_000)).toEqual({ wMs: TEN_MIN, bMs: TEN_MIN });
    expect(clock.flagTime()).toBeNull();
  });

  it('deducts elapsed time from the running side only', () => {
    const clock = new Clock({ wMs: TEN_MIN, bMs: TEN_MIN });
    clock.start('w', 1000);
    expect(clock.remaining('w', 4000)).toBe(TEN_MIN - 3000);
    expect(clock.remaining('b', 4000)).toBe(TEN_MIN);
  });

  it('switches after a move and adds the increment to the mover', () => {
    const clock = new Clock({ wMs: 60_000, bMs: 60_000 });
    // White's first move: no clock was running.
    clock.switchAfterMove('w', 2000, 0);
    expect(clock.snapshot(0)).toEqual({ wMs: 62_000, bMs: 60_000 });
    expect(clock.running).toBe('b');
    clock.switchAfterMove('b', 2000, 5000);
    expect(clock.snapshot(5000)).toEqual({ wMs: 62_000, bMs: 57_000 });
    expect(clock.running).toBe('w');
  });

  it('stops and freezes values', () => {
    const clock = new Clock({ wMs: 10_000, bMs: 10_000 });
    clock.start('b', 0);
    clock.stop(2500);
    expect(clock.running).toBeNull();
    expect(clock.snapshot(99_999)).toEqual({ wMs: 10_000, bMs: 7500 });
  });

  it('reports the flag time and never goes negative', () => {
    const clock = new Clock({ wMs: 12_000, bMs: TEN_MIN });
    clock.start('w', 1000);
    expect(clock.flagTime()).toBe(13_000);
    expect(clock.remaining('w', 20_000)).toBe(0);
    clock.stop(20_000);
    expect(clock.wMs).toBe(0);
  });

  it('restores snapshots with every clock stopped', () => {
    const clock = new Clock({ wMs: 1, bMs: 2 });
    clock.start('w', 0);
    clock.restore({ wMs: 30_000, bMs: 40_000 });
    expect(clock.running).toBeNull();
    expect(clock.snapshot(10_000)).toEqual({ wMs: 30_000, bMs: 40_000 });
  });
});
