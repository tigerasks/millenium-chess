import { describe, expect, it } from 'vitest';
import { DEFAULT_MATCH } from '../helpers/match';
import { GAME_KEY, clearGame, loadGame, saveGame, type SavedGame } from '../../../src/core/storage';
import { memoryStore } from '../helpers/memory-store';

function sample(): Omit<SavedGame, 'savedAt'> {
  return {
    schemaVersion: 2,
    config: {
      mode: 'computer',
      ...DEFAULT_MATCH,
      timeControl: { baseMinutes: 10, incrementSeconds: 0 },
      computer: { rank: 4, humanColor: 'b', colourChoice: 'random' },
    },
    movesUci: ['e2e4', 'e7e5'],
    clockSnapshots: [
      { wMs: 600_000, bMs: 600_000 },
      { wMs: 600_000, bMs: 600_000 },
      { wMs: 600_000, bMs: 595_000 },
    ],
    currentClock: { wMs: 598_000, bMs: 595_000 },
    clockStarted: true,
    lowTimeWarned: { w: false, b: false },
    flipped: true,
    drawOfferBlocked: { w: false, b: false },
  };
}

const SAVED_AT = new Date('2026-12-13T12:00:00.000Z');

describe('saved game storage', () => {
  it('round-trips a game', () => {
    const store = memoryStore();
    expect(saveGame(store, sample(), SAVED_AT)).toBe(true);
    expect(loadGame(store)).toEqual({ ...sample(), savedAt: '2026-12-13T12:00:00.000Z' });
  });

  it('returns null when nothing is saved', () => {
    expect(loadGame(memoryStore())).toBeNull();
  });

  it('clears the saved game', () => {
    const store = memoryStore();
    saveGame(store, sample(), SAVED_AT);
    clearGame(store);
    expect(store.data.has(GAME_KEY)).toBe(false);
  });

  it.each([
    ['corrupt JSON', '{"schemaVersion":1,'],
    ['an older schema version', JSON.stringify({ ...sample(), schemaVersion: 1, savedAt: 'x' })],
    ['a newer schema version', JSON.stringify({ ...sample(), schemaVersion: 3, savedAt: 'x' })],
    [
      'an illegal move',
      JSON.stringify({
        ...sample(),
        movesUci: ['e2e4', 'e2e4'],
        savedAt: 'x',
      }),
    ],
    [
      'mismatched snapshots',
      JSON.stringify({ ...sample(), clockSnapshots: [{ wMs: 1, bMs: 1 }], savedAt: 'x' }),
    ],
    [
      'a finished game',
      JSON.stringify({
        ...sample(),
        movesUci: ['f2f3', 'e7e5', 'g2g4', 'd8h4'],
        clockSnapshots: Array.from({ length: 5 }, () => ({ wMs: 1, bMs: 1 })),
        savedAt: 'x',
      }),
    ],
    [
      'an invalid config',
      JSON.stringify({ ...sample(), config: { mode: 'online' }, savedAt: 'x' }),
    ],
  ])('discards %s', (_label, raw) => {
    const store = memoryStore({ [GAME_KEY]: raw });
    expect(loadGame(store)).toBeNull();
    expect(store.data.has(GAME_KEY)).toBe(false);
  });

  it('discards a save naming a duellist missing from the roster', () => {
    const store = memoryStore();
    saveGame(store, sample(), SAVED_AT);
    expect(loadGame(store, ['yami-yugi', 'marik'])).not.toBeNull();
    expect(loadGame(store, ['yami-yugi', 'kaiba'])).toBeNull();
    expect(store.data.has(GAME_KEY)).toBe(false);
  });
});
