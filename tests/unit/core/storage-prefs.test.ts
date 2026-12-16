import { describe, expect, it } from 'vitest';
import {
  PREFS_KEY,
  defaultPrefs,
  loadPrefs,
  savePrefs,
  type KeyValueStore,
} from '../../../src/core/storage';
import { memoryStore } from '../helpers/memory-store';

const brokenStore: KeyValueStore = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
  removeItem: () => {
    throw new Error('SecurityError');
  },
};

describe('prefs storage', () => {
  it('uses spec defaults on a first visit', () => {
    const prefs = loadPrefs(memoryStore());
    expect(prefs).toEqual({
      muted: false,
      openingTrainer: false,
      captureAnimations: true,
      computerSetup: {
        rank: 4,
        colourChoice: 'w',
        timeControl: { baseMinutes: 10, incrementSeconds: 0 },
        you: 'yami-yugi',
        opponent: 'marik',
      },
      localSetup: {
        orientation: 'pass-and-play',
        timeControl: { baseMinutes: 10, incrementSeconds: 0 },
        white: 'yami-yugi',
        black: 'marik',
      },
    });
  });

  it('round-trips saved prefs', () => {
    const store = memoryStore();
    const prefs = defaultPrefs();
    prefs.muted = true;
    prefs.localSetup = {
      orientation: 'face-to-face',
      timeControl: { baseMinutes: 3, incrementSeconds: 2 },
      white: 'kaiba',
      black: 'random',
    };
    prefs.computerSetup.rank = 9;
    prefs.computerSetup.colourChoice = 'random';
    expect(savePrefs(store, prefs)).toBe(true);
    expect(loadPrefs(store)).toEqual(prefs);
  });

  it('falls back field by field for invalid data', () => {
    const store = memoryStore({
      [PREFS_KEY]: JSON.stringify({
        muted: 'yes',
        computerSetup: {
          rank: 11,
          colourChoice: 'b',
          timeControl: { baseMinutes: 999, incrementSeconds: 0 },
        },
        localSetup: { orientation: 'face-to-face' },
      }),
    });
    const prefs = loadPrefs(store);
    expect(prefs.muted).toBe(false);
    expect(prefs.computerSetup).toEqual({
      rank: 4,
      colourChoice: 'b',
      timeControl: { baseMinutes: 10, incrementSeconds: 0 },
      you: 'yami-yugi',
      opponent: 'marik',
    });
    expect(prefs.localSetup.orientation).toBe('face-to-face');
  });

  it('ignores corrupt JSON', () => {
    expect(loadPrefs(memoryStore({ [PREFS_KEY]: '{oops' }))).toEqual(defaultPrefs());
  });

  it('survives unavailable storage', () => {
    expect(loadPrefs(brokenStore)).toEqual(defaultPrefs());
    expect(savePrefs(brokenStore, defaultPrefs())).toBe(false);
  });

  it('round-trips unlimited time', () => {
    const store = memoryStore();
    const prefs = defaultPrefs();
    prefs.localSetup.timeControl = 'unlimited';
    savePrefs(store, prefs);
    expect(loadPrefs(store).localSetup.timeControl).toBe('unlimited');
  });
});
