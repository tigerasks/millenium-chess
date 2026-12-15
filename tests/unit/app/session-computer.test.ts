import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH } from '../helpers/match';
import { GameSession } from '../../../src/app/session';
import { seededRandom } from '../../../src/core/random';
import type { Color, GameConfig } from '../../../src/core/types';
import type { EngineClient } from '../../../src/engine/worker-client';

/** Engine that answers every `go` after `thinkMs` with the next scripted move. */
function scriptedEngine(moves: string[], thinkMs = 500): EngineClient & { sent: string[] } {
  const listeners = new Set<(line: string) => void>();
  const sent: string[] = [];
  return {
    options: new Set(['UCI_LimitStrength', 'UCI_Elo', 'MultiPV']),
    sent,
    send(command) {
      sent.push(command);
      if (command.startsWith('go')) {
        const move = moves.shift();
        setTimeout(() => {
          for (const l of [...listeners]) l(`bestmove ${move ?? '(none)'}`);
        }, thinkMs);
      }
    },
    onLine(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function computerConfig(humanColor: Color): GameConfig {
  return {
    mode: 'computer',
    ...DEFAULT_MATCH,
    timeControl: { baseMinutes: 10, incrementSeconds: 0 },
    computer: { rank: 10, humanColor, colourChoice: humanColor },
  };
}

describe('GameSession (computer)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('requires an engine', () => {
    expect(
      () =>
        new GameSession(computerConfig('w'), { now: () => Date.now(), random: seededRandom(1) }),
    ).toThrow();
  });

  it("replies to the human's move while its clock runs", async () => {
    const engine = scriptedEngine(['e7e5']);
    const session = new GameSession(computerConfig('w'), {
      now: () => Date.now(),
      random: seededRandom(1),
      engine,
    });
    session.start();
    expect(session.submitHumanMove('e2e4')).toBe(true);
    expect(session.canHumanMove()).toBe(false);
    expect(session.submitHumanMove('d7d5')).toBe(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(session.state.history.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(session.state.clock.bMs).toBe(599_500);
    expect(session.canHumanMove()).toBe(true);
  });

  it('moves first as White without running a clock', async () => {
    const engine = scriptedEngine(['d2d4']);
    const session = new GameSession(computerConfig('b'), {
      now: () => Date.now(),
      random: seededRandom(1),
      engine,
    });
    session.start();
    expect(session.state.runningClock).toBeNull();
    await vi.advanceTimersByTimeAsync(500);
    expect(session.state.history.map((m) => m.san)).toEqual(['d4']);
    expect(session.state.clock.wMs).toBe(600_000);
    expect(session.state.runningClock).toBe('b');
  });

  it('lets only the human resign', () => {
    const session = new GameSession(computerConfig('w'), {
      now: () => Date.now(),
      random: seededRandom(1),
      engine: scriptedEngine([]),
    });
    session.start();
    expect(session.canResign('b')).toBe(false);
    expect(session.canResign('w')).toBe(true);
    expect(session.canOfferDraw('w')).toBe(false);
  });

  it('flips only in computer games', () => {
    const session = new GameSession(computerConfig('w'), {
      now: () => Date.now(),
      random: seededRandom(1),
      engine: scriptedEngine([]),
    });
    session.flip();
    expect(session.state.flipped).toBe(true);
    const local = new GameSession(
      { mode: 'local', timeControl: { baseMinutes: 10, incrementSeconds: 0 }, ...DEFAULT_MATCH },
      { now: () => Date.now(), random: seededRandom(1) },
    );
    local.flip();
    expect(local.state.flipped).toBe(false);
  });

  it('ignores a late engine move after the game ends', async () => {
    const engine = scriptedEngine(['e7e5'], 3000);
    const session = new GameSession(computerConfig('w'), {
      now: () => Date.now(),
      random: seededRandom(1),
      engine,
    });
    session.start();
    session.submitHumanMove('e2e4');
    session.setClock({ wMs: 600_000, bMs: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(session.state.outcome?.reason).toBe('timeout');
    expect(engine.sent.at(-1)).toBe('stop');
    await vi.advanceTimersByTimeAsync(5000);
    expect(session.state.history).toHaveLength(1);
  });

  describe('undo', () => {
    function humanWhite(moves: string[], thinkMs = 500) {
      const engine = scriptedEngine(moves, thinkMs);
      const session = new GameSession(computerConfig('w'), {
        now: () => Date.now(),
        random: seededRandom(1),
        engine,
      });
      session.start();
      return { session, engine };
    }

    it("takes back the computer's reply and the human's move", async () => {
      const { session } = humanWhite(['e7e5']);
      expect(session.canUndo()).toBe(false);
      session.submitHumanMove('e2e4');
      await vi.advanceTimersByTimeAsync(500);
      session.undo();
      expect(session.state.history).toHaveLength(0);
      expect(session.state.turn).toBe('w');
      expect(session.state.runningClock).toBeNull();
    });

    it('cancels a running search and takes back only the human move', async () => {
      const { session, engine } = humanWhite(['e7e5', 'b8c6'], 2000);
      session.submitHumanMove('e2e4');
      await vi.advanceTimersByTimeAsync(2000);
      session.submitHumanMove('g1f3');
      await vi.advanceTimersByTimeAsync(300);
      session.undo();
      expect(engine.sent.at(-1)).toBe('stop');
      expect(session.state.history.map((m) => m.san)).toEqual(['e4', 'e5']);
      expect(session.state.turn).toBe('w');
      expect(session.state.runningClock).toBe('w');
      await vi.advanceTimersByTimeAsync(5000);
      expect(session.state.history).toHaveLength(2);
    });

    it('waits for the human to move when the computer opened', async () => {
      const engine = scriptedEngine(['d2d4', 'c1f4']);
      const session = new GameSession(computerConfig('b'), {
        now: () => Date.now(),
        random: seededRandom(1),
        engine,
      });
      session.start();
      await vi.advanceTimersByTimeAsync(500);
      expect(session.canUndo()).toBe(false);
      session.submitHumanMove('d7d5');
      await vi.advanceTimersByTimeAsync(500);
      session.undo();
      expect(session.state.history.map((m) => m.san)).toEqual(['d4']);
      expect(session.state.turn).toBe('b');
    });
  });

  it('cancels the search on pause and searches afresh on resume', async () => {
    const engine = scriptedEngine(['e7e5', 'c7c5'], 1000);
    const session = new GameSession(computerConfig('w'), {
      now: () => Date.now(),
      random: seededRandom(1),
      engine,
    });
    session.start();
    session.submitHumanMove('e2e4');
    await vi.advanceTimersByTimeAsync(400);
    session.pause();
    expect(engine.sent.at(-1)).toBe('stop');
    await vi.advanceTimersByTimeAsync(2000);
    expect(session.state.history).toHaveLength(1);
    session.resume();
    await vi.advanceTimersByTimeAsync(1000);
    expect(session.state.history.map((m) => m.san)).toEqual(['e4', 'c5']);
  });
});
