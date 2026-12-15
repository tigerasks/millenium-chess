import { opposite, type ClockSetting, type ClockSnapshot, type Color } from './types';

export function baseTimeMs(tc: ClockSetting): number {
  if (tc === 'unlimited') return 0;
  return tc.baseMinutes * 60_000;
}

export function incrementMs(tc: ClockSetting): number {
  if (tc === 'unlimited') return 0;
  return tc.incrementSeconds * 1000;
}

/**
 * Two-sided chess clock. Pure model: every method takes the current time explicitly.
 * Stored values exclude the running side's elapsed time since `startedAt`.
 */
export class Clock {
  wMs: number;
  bMs: number;
  running: Color | null = null;
  startedAt: number | null = null;

  constructor(initial: ClockSnapshot) {
    this.wMs = initial.wMs;
    this.bMs = initial.bMs;
  }

  static fromTimeControl(tc: ClockSetting): Clock {
    const base = baseTimeMs(tc);
    return new Clock({ wMs: base, bMs: base });
  }

  /** Starts `color`'s clock, stopping any other running clock first. */
  start(color: Color, now: number): void {
    this.stop(now);
    this.running = color;
    this.startedAt = now;
  }

  /** Stops the running clock, deducting its elapsed time. */
  stop(now: number): void {
    if (this.running !== null) {
      this.set(this.running, this.remaining(this.running, now));
    }
    this.running = null;
    this.startedAt = null;
  }

  /** FR-15: stop the mover's clock, add the increment, start the opponent's. */
  switchAfterMove(mover: Color, incrementMs: number, now: number): void {
    this.stop(now);
    this.set(mover, this.stored(mover) + incrementMs);
    this.start(opposite(mover), now);
  }

  remaining(color: Color, now: number): number {
    const stored = this.stored(color);
    if (this.running !== color || this.startedAt === null) return stored;
    return Math.max(0, stored - Math.max(0, now - this.startedAt));
  }

  /** Time at which the running side reaches zero, or null if no clock runs. */
  flagTime(): number | null {
    if (this.running === null || this.startedAt === null) return null;
    return this.startedAt + this.stored(this.running);
  }

  snapshot(now: number): ClockSnapshot {
    return { wMs: this.remaining('w', now), bMs: this.remaining('b', now) };
  }

  /** Sets both clocks; leaves every clock stopped. */
  restore(snapshot: ClockSnapshot): void {
    this.wMs = snapshot.wMs;
    this.bMs = snapshot.bMs;
    this.running = null;
    this.startedAt = null;
  }

  private stored(color: Color): number {
    return color === 'w' ? this.wMs : this.bMs;
  }

  private set(color: Color, ms: number): void {
    if (color === 'w') this.wMs = ms;
    else this.bMs = ms;
  }
}
