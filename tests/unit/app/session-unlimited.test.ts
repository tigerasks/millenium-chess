import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH } from '../helpers/match';
import { GameSession } from '../../../src/app/session';
import { seededRandom } from '../../../src/core/random';
import type { GameConfig } from '../../../src/core/types';
import type { EngineClient } from '../../../src/engine/worker-client';

const LOCAL: GameConfig = {
  mode: 'local',
  ...DEFAULT_MATCH,
  timeControl: 'unlimited',
  local: { orientation: 'pass-and-play' },
};

function recordingEngine(): EngineClient & { sent: string[] } {
  const listeners = new Set<(line: string) => void>();
  const sent: string[] = [];
  return {
    options: new Set(['UCI_LimitStrength', 'UCI_Elo', 'MultiPV']),
    sent,
    send(command) {
      sent.push(command);
      if (command.startsWith('go')) {
        setTimeout(() => listeners.forEach((l) => l('bestmove e7e5')), 10);
      }
    },
    onLine(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

describe('GameSession with unlimited time', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('never runs a clock or ends on time', () => {
    const session = new GameSession(LOCAL, { now: () => Date.now(), random: seededRandom(1) });
    const lowTime = vi.fn();
    session.on('lowTime', lowTime);
    session.start();
    session.submitHumanMove('e2e4');
    session.submitHumanMove('e7e5');
    vi.advanceTimersByTime(3_600_000);
    expect(session.state.runningClock).toBeNull();
    expect(session.state.status).toBe('playing');
    expect(lowTime).not.toHaveBeenCalled();
  });

  it('keeps undo, pause and resume working', () => {
    const session = new GameSession(LOCAL, { now: () => Date.now(), random: seededRandom(1) });
    session.start();
    session.submitHumanMove('e2e4');
    session.pause();
    expect(session.canHumanMove()).toBe(false);
    session.resume();
    expect(session.state.runningClock).toBeNull();
    session.undo();
    expect(session.state.history).toHaveLength(0);
    expect(session.submitHumanMove('d2d4')).toBe(true);
  });

  it("lets the computer think for its rank's cap", async () => {
    const engine = recordingEngine();
    const session = new GameSession(
      {
        mode: 'computer',
        ...DEFAULT_MATCH,
        timeControl: 'unlimited',
        computer: { rank: 10, humanColor: 'w', colourChoice: 'w' },
      },
      { now: () => Date.now(), random: seededRandom(1), engine },
    );
    session.start();
    session.submitHumanMove('e2e4');
    await vi.advanceTimersByTimeAsync(20);
    expect(engine.sent).toContain('go movetime 2000');
    expect(session.state.history.map((m) => m.san)).toEqual(['e4', 'e5']);
  });

  it('exports PGN with no time control', () => {
    const session = new GameSession(LOCAL, { now: () => Date.now(), random: seededRandom(1) });
    session.start();
    expect(session.exportPgn(new Date(2026, 0, 1))).toContain('[TimeControl "-"]');
  });
});
