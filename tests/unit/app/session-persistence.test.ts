import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH } from '../helpers/match';
import { GameSession, type GamePersistence } from '../../../src/app/session';
import { seededRandom } from '../../../src/core/random';
import type { SavedGame } from '../../../src/core/storage';
import type { GameConfig } from '../../../src/core/types';

const LOCAL: GameConfig = {
  mode: 'local',
  ...DEFAULT_MATCH,
  timeControl: { baseMinutes: 5, incrementSeconds: 2 },
  local: { orientation: 'face-to-face' },
};

function recorder(): GamePersistence & {
  saved: Omit<SavedGame, 'savedAt'>[];
  cleared: number;
} {
  const rec = {
    saved: [] as Omit<SavedGame, 'savedAt'>[],
    cleared: 0,
    save: (game: Omit<SavedGame, 'savedAt'>) => void rec.saved.push(game),
    clear: () => void rec.cleared++,
  };
  return rec;
}

describe('GameSession persistence', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('saves after every move with clock snapshots', () => {
    const persist = recorder();
    const session = new GameSession(LOCAL, {
      now: () => Date.now(),
      random: seededRandom(1),
      persist,
    });
    session.start();
    session.submitHumanMove('e2e4');
    vi.advanceTimersByTime(4000);
    session.submitHumanMove('e7e5');
    vi.advanceTimersByTime(1000);
    session.pause();
    const last = persist.saved.at(-1);
    expect(last).toEqual({
      schemaVersion: 2,
      config: LOCAL,
      movesUci: ['e2e4', 'e7e5'],
      clockSnapshots: [
        { wMs: 300_000, bMs: 300_000 },
        { wMs: 302_000, bMs: 300_000 },
        { wMs: 302_000, bMs: 298_000 },
      ],
      currentClock: { wMs: 301_000, bMs: 298_000 },
      clockStarted: true,
      lowTimeWarned: { w: false, b: false },
      flipped: false,
      drawOfferBlocked: { w: false, b: false },
    });
  });

  it('clears the save when the game ends', () => {
    const persist = recorder();
    const session = new GameSession(LOCAL, {
      now: () => Date.now(),
      random: seededRandom(1),
      persist,
    });
    session.start();
    session.submitHumanMove('e2e4');
    session.resign('b');
    expect(persist.cleared).toBe(1);
  });

  it('resumes a saved game in the paused state', () => {
    const persist = recorder();
    const original = new GameSession(LOCAL, {
      now: () => Date.now(),
      random: seededRandom(1),
      persist,
    });
    original.start();
    for (const move of ['e2e4', 'e7e5', 'g1f3']) {
      original.submitHumanMove(move);
      vi.advanceTimersByTime(1500);
    }
    original.pause();
    const saved = { ...(persist.saved.at(-1) as Omit<SavedGame, 'savedAt'>), savedAt: 'x' };
    original.dispose();

    const resumed = new GameSession(
      LOCAL,
      { now: () => Date.now(), random: seededRandom(1) },
      saved,
    );
    resumed.start();
    expect(resumed.state.paused).toBe(true);
    expect(resumed.state.history.map((m) => m.san)).toEqual(['e4', 'e5', 'Nf3']);
    expect(resumed.state.clock).toEqual(saved.currentClock);
    vi.advanceTimersByTime(3000);
    expect(resumed.state.clock).toEqual(saved.currentClock);
    resumed.resume();
    vi.advanceTimersByTime(1000);
    expect(resumed.state.clock.bMs).toBe(saved.currentClock.bMs - 1000);
    resumed.undo();
    expect(resumed.state.history).toHaveLength(2);
    expect(resumed.state.clock).toEqual(saved.clockSnapshots[2]);
  });

  it('rejects a save with an illegal move', () => {
    const saved: SavedGame = {
      schemaVersion: 2,
      config: LOCAL,
      movesUci: ['e2e5'],
      clockSnapshots: [
        { wMs: 1, bMs: 1 },
        { wMs: 1, bMs: 1 },
      ],
      currentClock: { wMs: 1, bMs: 1 },
      clockStarted: true,
      lowTimeWarned: { w: false, b: false },
      flipped: false,
      drawOfferBlocked: { w: false, b: false },
      savedAt: 'x',
    };
    expect(
      () => new GameSession(LOCAL, { now: () => Date.now(), random: seededRandom(1) }, saved),
    ).toThrow();
  });
});
