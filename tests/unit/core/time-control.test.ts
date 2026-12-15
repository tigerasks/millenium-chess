import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIME_CONTROL,
  TIME_PRESETS,
  clampBaseMinutes,
  clampIncrementSeconds,
  clockSettingLabel,
  isClockSetting,
  isPreset,
  isTimeControl,
  timeControlLabel,
} from '../../../src/core/time-control';

describe('time controls', () => {
  it('lists the presets from the spec with 10+0 as default', () => {
    expect(TIME_PRESETS.map(timeControlLabel)).toEqual([
      '1+0',
      '3+0',
      '3+2',
      '5+0',
      '10+0',
      '15+10',
      '30+0',
    ]);
    expect(timeControlLabel(DEFAULT_TIME_CONTROL)).toBe('10+0');
    expect(isPreset(DEFAULT_TIME_CONTROL)).toBe(true);
    expect(isPreset({ baseMinutes: 7, incrementSeconds: 3 })).toBe(false);
  });

  it('clamps base minutes to 1–180', () => {
    expect(clampBaseMinutes(500)).toBe(180);
    expect(clampBaseMinutes(0)).toBe(1);
    expect(clampBaseMinutes(12.4)).toBe(12);
    expect(clampBaseMinutes(Number.NaN)).toBe(1);
  });

  it('clamps increment seconds to 0–60', () => {
    expect(clampIncrementSeconds(-3)).toBe(0);
    expect(clampIncrementSeconds(61)).toBe(60);
    expect(clampIncrementSeconds(5)).toBe(5);
  });

  it('validates stored values', () => {
    expect(isTimeControl({ baseMinutes: 3, incrementSeconds: 2 })).toBe(true);
    expect(isTimeControl({ baseMinutes: 0, incrementSeconds: 2 })).toBe(false);
    expect(isTimeControl({ baseMinutes: 3 })).toBe(false);
    expect(isTimeControl(null)).toBe(false);
  });

  it('accepts unlimited as a clock setting', () => {
    expect(isClockSetting('unlimited')).toBe(true);
    expect(isClockSetting({ baseMinutes: 5, incrementSeconds: 0 })).toBe(true);
    expect(isClockSetting('forever')).toBe(false);
    expect(clockSettingLabel('unlimited')).toBe('Unlimited');
    expect(clockSettingLabel({ baseMinutes: 3, incrementSeconds: 2 })).toBe('3+2');
  });
});
