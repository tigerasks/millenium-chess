import type { ClockSetting, TimeControl } from './types';

/** Presets from 01 §5.3; Custom is offered separately. */
export const TIME_PRESETS: readonly TimeControl[] = [
  { baseMinutes: 1, incrementSeconds: 0 },
  { baseMinutes: 3, incrementSeconds: 0 },
  { baseMinutes: 3, incrementSeconds: 2 },
  { baseMinutes: 5, incrementSeconds: 0 },
  { baseMinutes: 10, incrementSeconds: 0 },
  { baseMinutes: 15, incrementSeconds: 10 },
  { baseMinutes: 30, incrementSeconds: 0 },
];

export const DEFAULT_TIME_CONTROL: TimeControl = { baseMinutes: 10, incrementSeconds: 0 };

export const BASE_MINUTES_RANGE = { min: 1, max: 180 } as const;
export const INCREMENT_SECONDS_RANGE = { min: 0, max: 60 } as const;

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** FR-4: whole minutes 1–180, whole seconds 0–60; out-of-range values go to the nearest limit. */
export function clampBaseMinutes(value: number): number {
  return clampInt(value, BASE_MINUTES_RANGE.min, BASE_MINUTES_RANGE.max);
}

export function clampIncrementSeconds(value: number): number {
  return clampInt(value, INCREMENT_SECONDS_RANGE.min, INCREMENT_SECONDS_RANGE.max);
}

export function clampTimeControl(tc: TimeControl): TimeControl {
  return {
    baseMinutes: clampBaseMinutes(tc.baseMinutes),
    incrementSeconds: clampIncrementSeconds(tc.incrementSeconds),
  };
}

export function sameTimeControl(a: TimeControl, b: TimeControl): boolean {
  return a.baseMinutes === b.baseMinutes && a.incrementSeconds === b.incrementSeconds;
}

export function isPreset(tc: TimeControl): boolean {
  return TIME_PRESETS.some((p) => sameTimeControl(p, tc));
}

/** "10+0" style label. */
export function timeControlLabel(tc: TimeControl): string {
  return `${tc.baseMinutes}+${tc.incrementSeconds}`;
}

export function isTimeControl(value: unknown): value is TimeControl {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['baseMinutes'] === 'number' &&
    typeof v['incrementSeconds'] === 'number' &&
    Number.isInteger(v['baseMinutes']) &&
    Number.isInteger(v['incrementSeconds']) &&
    v['baseMinutes'] >= BASE_MINUTES_RANGE.min &&
    v['baseMinutes'] <= BASE_MINUTES_RANGE.max &&
    v['incrementSeconds'] >= INCREMENT_SECONDS_RANGE.min &&
    v['incrementSeconds'] <= INCREMENT_SECONDS_RANGE.max
  );
}

export function isClockSetting(value: unknown): value is ClockSetting {
  return value === 'unlimited' || isTimeControl(value);
}

/** "10+0" for timed controls, "Unlimited" otherwise. */
export function clockSettingLabel(setting: ClockSetting): string {
  return setting === 'unlimited' ? 'Unlimited' : timeControlLabel(setting);
}
