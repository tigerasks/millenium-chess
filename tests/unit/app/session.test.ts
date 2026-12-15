import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_MATCH } from '../helpers/match';
import { GameSession } from '../../../src/app/session';
import { seededRandom } from '../../../src/core/random';
import type { GameConfig } from '../../../src/core/types';

const LOCAL_10_0: GameConfig = {
  mode: 'local',
  ...DEFAULT_MATCH,
  timeControl: { baseMinutes: 10, incrementSeconds: 0 },
  local: { orientation: 'pass-and-play' },
};

function createSession(config: GameConfig = LOCAL_10_0): GameSession {
  const session = new GameSession(config, { now: () => Date.now(), random: seededRandom(1) });
  session.start();
  return session;
}

describe('GameSession (local)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts with White to move and no clock running', () => {
    const session = createSession();
    vi.advanceTimersByTime(5000);
    expect(session.state.turn).toBe('w');
    expect(session.state.runningClock).toBeNull();
    expect(session.state.clock).toEqual({ wMs: 600_000, bMs: 600_000 });
    expect(session.canHumanMove()).toBe(true);
  });

  it('applies legal human moves and rejects illegal ones', () => {
    const session = createSession();
    expect(session.submitHumanMove('e2e5')).toBe(false);
    expect(session.submitHumanMove('e2e4')).toBe(true);
    expect(session.submitHumanMove('e2e4')).toBe(false);
    expect(session.state.history.map((m) => m.san)).toEqual(['e4']);
    expect(session.state.lastMove?.to).toBe('e4');
  });

  it("starts Black's clock after White's first move", () => {
    const session = createSession();
    session.submitHumanMove('e2e4');
    vi.advanceTimersByTime(3000);
    expect(session.state.runningClock).toBe('b');
    expect(session.state.clock).toEqual({ wMs: 600_000, bMs: 597_000 });
  });

  it('adds the increment to the mover', () => {
    const session = createSession({
      ...LOCAL_10_0,
      timeControl: { baseMinutes: 1, incrementSeconds: 2 },
    });
    session.submitHumanMove('e2e4');
    expect(session.state.clock.wMs).toBe(62_000);
  });

  it('emits move and change events', () => {
    const session = createSession();
    const moves: string[] = [];
    const changes = vi.fn();
    session.on('move', (m) => moves.push(m.san));
    session.on('change', changes);
    session.submitHumanMove('g1f3');
    expect(moves).toEqual(['Nf3']);
    expect(changes).toHaveBeenCalled();
  });

  it('ends on checkmate and blocks further input', () => {
    const session = createSession();
    const gameOver = vi.fn();
    session.on('gameOver', gameOver);
    for (const move of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) session.submitHumanMove(move);
    expect(gameOver).toHaveBeenCalledWith({ result: '0-1', reason: 'checkmate', winner: 'b' });
    expect(session.state.status).toBe('over');
    expect(session.state.runningClock).toBeNull();
    expect(session.canHumanMove()).toBe(false);
  });

  it('ends on time when the running clock flags', () => {
    const session = createSession();
    const gameOver = vi.fn();
    session.on('gameOver', gameOver);
    session.submitHumanMove('e2e4');
    session.submitHumanMove('e7e5');
    session.setClock({ wMs: 1500, bMs: 600_000 });
    vi.advanceTimersByTime(1499);
    expect(gameOver).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(gameOver).toHaveBeenCalledWith({ result: '0-1', reason: 'timeout', winner: 'b' });
    expect(session.state.clock.wMs).toBe(0);
  });

  it('draws on time when the opponent cannot mate', () => {
    const session = createSession();
    session.loadPosition('8/8/4kn2/8/8/3QK3/8/8 w - - 0 1');
    session.submitHumanMove('d3d4');
    session.submitHumanMove('f6g4');
    session.setClock({ wMs: 1000, bMs: 1000 });
    vi.advanceTimersByTime(1000);
    expect(session.state.outcome).toEqual({ result: '1/2-1/2', reason: 'timeout-vs-insufficient' });
  });

  it('warns once per side when crossing ten seconds', () => {
    const session = createSession();
    const lowTime = vi.fn();
    session.on('lowTime', lowTime);
    session.submitHumanMove('e2e4');
    session.setClock({ wMs: 600_000, bMs: 12_000 });
    vi.advanceTimersByTime(1999);
    expect(lowTime).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(lowTime).toHaveBeenCalledWith('b');
    session.checkTime();
    expect(lowTime).toHaveBeenCalledTimes(1);
  });

  it('restarts from a FEN with fresh clocks', () => {
    const session = createSession();
    session.submitHumanMove('e2e4');
    session.loadPosition('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    expect(session.state.history).toHaveLength(0);
    expect(session.state.runningClock).toBeNull();
    expect(session.submitHumanMove('a7a8n')).toBe(true);
    expect(session.position.pieceAt('a8')).toEqual({ color: 'w', type: 'n' });
  });

  it('stops timers on dispose', () => {
    const session = createSession();
    const gameOver = vi.fn();
    session.on('gameOver', gameOver);
    session.submitHumanMove('e2e4');
    session.dispose();
    vi.advanceTimersByTime(700_000);
    expect(gameOver).not.toHaveBeenCalled();
  });

  describe('resignation', () => {
    it('either side can resign in local games', () => {
      const session = createSession();
      session.resign('b');
      expect(session.state.outcome).toEqual({ result: '1-0', reason: 'resignation', winner: 'w' });
      expect(session.state.status).toBe('over');
    });
  });

  describe('draw offers', () => {
    it('ends the game when accepted', () => {
      const session = createSession();
      session.offerDraw('w');
      expect(session.state.drawOffer).toBe('w');
      session.respondDraw(true);
      expect(session.state.outcome).toEqual({ result: '1/2-1/2', reason: 'agreement' });
      expect(session.state.drawOffer).toBeUndefined();
    });

    it('blocks the offerer after a decline until they move', () => {
      const session = createSession();
      session.offerDraw('w');
      session.respondDraw(false);
      expect(session.state.drawOffer).toBeUndefined();
      expect(session.canOfferDraw('w')).toBe(false);
      expect(session.canOfferDraw('b')).toBe(true);
      session.submitHumanMove('e2e4');
      expect(session.canOfferDraw('w')).toBe(true);
    });

    it('is withdrawn when the opponent moves instead of answering', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      session.offerDraw('w');
      session.submitHumanMove('e7e5');
      expect(session.state.drawOffer).toBeUndefined();
      expect(session.canOfferDraw('w')).toBe(false);
      session.submitHumanMove('g1f3');
      expect(session.canOfferDraw('w')).toBe(true);
    });

    it('stays pending when the offering side moves', () => {
      const session = createSession();
      session.offerDraw('w');
      session.submitHumanMove('e2e4');
      expect(session.state.drawOffer).toBe('w');
    });

    it('allows only one pending offer', () => {
      const session = createSession();
      session.offerDraw('w');
      expect(session.canOfferDraw('b')).toBe(false);
      session.offerDraw('b');
      expect(session.state.drawOffer).toBe('w');
    });

    it('keeps clocks running during an offer', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      session.offerDraw('w');
      vi.advanceTimersByTime(2000);
      expect(session.state.clock.bMs).toBe(598_000);
    });
  });

  describe('undo', () => {
    it('is unavailable before the first move', () => {
      const session = createSession();
      expect(session.canUndo()).toBe(false);
    });

    it('takes back one move and restores both clocks', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      vi.advanceTimersByTime(3000);
      session.submitHumanMove('e7e5');
      vi.advanceTimersByTime(4000);
      session.undo();
      expect(session.state.history.map((m) => m.san)).toEqual(['e4']);
      expect(session.state.turn).toBe('b');
      expect(session.state.clock).toEqual({ wMs: 600_000, bMs: 600_000 });
      expect(session.state.runningClock).toBe('b');
    });

    it('stops every clock when back at the start', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      vi.advanceTimersByTime(3000);
      session.undo();
      expect(session.state.history).toHaveLength(0);
      expect(session.state.runningClock).toBeNull();
      expect(session.state.clockStarted).toBe(false);
      expect(session.canUndo()).toBe(false);
    });

    it('withdraws a pending draw offer', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      session.offerDraw('b');
      session.undo();
      expect(session.state.drawOffer).toBeUndefined();
      expect(session.canOfferDraw('b')).toBe(true);
    });

    it('is unavailable after the game ends', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      session.resign('w');
      expect(session.canUndo()).toBe(false);
    });
  });

  describe('pause', () => {
    it('freezes both clocks and blocks input until resumed', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      vi.advanceTimersByTime(1000);
      session.pause();
      const frozen = session.state.clock;
      vi.advanceTimersByTime(2000);
      expect(session.state.clock).toEqual(frozen);
      expect(session.state.paused).toBe(true);
      expect(session.canHumanMove()).toBe(false);
      expect(session.submitHumanMove('e7e5')).toBe(false);
      session.resume();
      vi.advanceTimersByTime(500);
      expect(session.state.clock.bMs).toBe(frozen.bMs - 500);
      expect(session.submitHumanMove('e7e5')).toBe(true);
    });

    it('does not flag while paused', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      session.setClock({ wMs: 600_000, bMs: 1000 });
      session.pause();
      vi.advanceTimersByTime(5000);
      expect(session.state.status).toBe('playing');
    });

    it('keeps clocks stopped when undoing while paused', () => {
      const session = createSession();
      session.submitHumanMove('e2e4');
      session.submitHumanMove('e7e5');
      session.pause();
      session.undo();
      expect(session.state.runningClock).toBeNull();
      session.resume();
      expect(session.state.runningClock).toBe('b');
    });
  });

  it('exports the game as PGN', () => {
    const session = new GameSession(LOCAL_10_0, {
      now: () => Date.now(),
      random: seededRandom(1),
      site: 'https://example.test/',
    });
    session.start();
    for (const move of ['f2f3', 'e7e5', 'g2g4', 'd8h4']) session.submitHumanMove(move);
    const pgn = session.exportPgn(new Date(2026, 0, 2));
    expect(pgn).toContain('[Site "https://example.test/"]');
    expect(pgn).toContain('[Date "2026.01.02"]');
    expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1');
  });
});
