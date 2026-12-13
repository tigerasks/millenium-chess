import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { START_FEN } from '../../../src/core/game';
import { seededRandom } from '../../../src/core/random';
import { getRank, RANKS } from '../../../src/core/ranks';
import type { RankId } from '../../../src/core/types';
import type { EngineClient } from '../../../src/engine/worker-client';
import { isAbortError, type MoveRequest } from '../../../src/players/controller';
import { ENGINE_GRACE_MS, EngineController } from '../../../src/players/engine';

const ALL_OPTIONS = ['UCI_LimitStrength', 'UCI_Elo', 'MultiPV', 'Threads', 'Hash'];

interface MockEngine extends EngineClient {
  sent: string[];
  emit(line: string): void;
  /** Lines emitted 10 ms after each `go`. Null disables replies. */
  reply: string[] | null;
}

function mockEngine(options: string[] = ALL_OPTIONS): MockEngine {
  const listeners = new Set<(line: string) => void>();
  const engine: MockEngine = {
    options: new Set(options),
    sent: [],
    reply: ['info depth 1 multipv 1 score cp 30 pv e7e5', 'bestmove e7e5'],
    emit: (line) => {
      for (const listener of [...listeners]) listener(line);
    },
    send(command) {
      engine.sent.push(command);
      if (command.startsWith('go') && engine.reply) {
        const lines = engine.reply;
        setTimeout(() => lines.forEach((l) => engine.emit(l)), 10);
      }
    },
    onLine(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return engine;
}

const AFTER_E4: MoveRequest = {
  startFen: START_FEN,
  fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
  movesUci: ['e2e4'],
  myClockMs: 600_000,
  incrementMs: 0,
};

function controller(engine: EngineClient, rank: RankId, seed = 1): EngineController {
  return new EngineController(engine, getRank(rank), {
    random: seededRandom(seed),
    now: () => Date.now(),
  });
}

async function play(
  c: EngineController,
  ctx: MoveRequest = AFTER_E4,
  signal = new AbortController().signal,
): Promise<string> {
  const promise = c.requestMove(ctx, signal);
  await vi.advanceTimersByTimeAsync(10_000);
  return promise;
}

describe('EngineController', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const expectedCommands: Record<RankId, string[]> = {
    1: [
      'setoption name UCI_LimitStrength value false',
      'setoption name MultiPV value 8',
      'go depth 1',
    ],
    2: [
      'setoption name UCI_LimitStrength value false',
      'setoption name MultiPV value 6',
      'go depth 2',
    ],
    3: [
      'setoption name UCI_LimitStrength value false',
      'setoption name MultiPV value 5',
      'go depth 3',
    ],
    4: [
      'setoption name UCI_LimitStrength value false',
      'setoption name MultiPV value 4',
      'go depth 5',
    ],
    5: [
      'setoption name UCI_LimitStrength value false',
      'setoption name MultiPV value 3',
      'go depth 8',
    ],
    6: [
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1600',
      'setoption name MultiPV value 1',
      'go movetime 800',
    ],
    7: [
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 2000',
      'setoption name MultiPV value 1',
      'go movetime 1000',
    ],
    8: [
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 2400',
      'setoption name MultiPV value 1',
      'go movetime 1200',
    ],
    9: [
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 2800',
      'setoption name MultiPV value 1',
      'go movetime 1500',
    ],
    10: [
      'setoption name UCI_LimitStrength value false',
      'setoption name MultiPV value 1',
      'go movetime 2000',
    ],
  };

  it.each(RANKS.map((r) => r.id))('rank %i sends the strength table commands', async (id) => {
    const engine = mockEngine();
    await play(controller(engine, id));
    const [setOptions, go] = [expectedCommands[id].slice(0, -1), expectedCommands[id].at(-1)];
    expect(engine.sent).toEqual([
      'ucinewgame',
      ...setOptions,
      'isready',
      'position startpos moves e2e4',
      go,
    ]);
  });

  it('sends new-game commands once per game', async () => {
    const engine = mockEngine();
    const c = controller(engine, 10);
    await play(c);
    engine.sent.length = 0;
    await play(c);
    expect(engine.sent).toEqual(['position startpos moves e2e4', 'go movetime 2000']);
  });

  it('respects the budget formula', async () => {
    const engine = mockEngine();
    await play(controller(engine, 10), { ...AFTER_E4, myClockMs: 15_000, incrementMs: 1000 });
    expect(engine.sent.at(-1)).toBe('go movetime 1300');
  });

  it('uses a FEN position when the game did not start from the standard position', async () => {
    const engine = mockEngine();
    const fen = '8/8/8/8/8/7K/p7/7k b - - 0 1';
    engine.reply = ['bestmove a2a1q'];
    const move = await play(controller(engine, 10), {
      startFen: fen,
      fen,
      movesUci: [],
      myClockMs: 60_000,
      incrementMs: 0,
    });
    expect(engine.sent).toContain(`position fen ${fen}`);
    expect(move).toBe('a2a1q');
  });

  it('falls back to depth limits when strength options are missing', async () => {
    const engine = mockEngine(['MultiPV']);
    await play(controller(engine, 7));
    expect(engine.sent).toEqual([
      'ucinewgame',
      'setoption name MultiPV value 1',
      'isready',
      'position startpos moves e2e4',
      'go depth 12',
    ]);
  });

  it('stops a weakened search at its budget and uses the lines found', async () => {
    const engine = mockEngine();
    engine.reply = null;
    const c = new EngineController(engine, getRank(5), {
      random: () => 0.5,
      now: () => Date.now(),
    });
    const promise = c.requestMove(AFTER_E4, new AbortController().signal);
    await vi.advanceTimersByTimeAsync(999);
    expect(engine.sent).not.toContain('stop');
    engine.emit('info depth 4 multipv 1 score cp 20 pv c7c5');
    await vi.advanceTimersByTimeAsync(1);
    expect(engine.sent.at(-1)).toBe('stop');
    engine.emit('bestmove c7c5');
    await vi.advanceTimersByTimeAsync(2000);
    await expect(promise).resolves.toBe('c7c5');
  });

  it('waits at least the human-feel delay for weakened ranks', async () => {
    const engine = mockEngine();
    const promise = controller(engine, 1).requestMove(AFTER_E4, new AbortController().signal);
    let done = false;
    void promise.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(399);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(801);
    expect(done).toBe(true);
  });

  it('plays a random legal move when the engine never answers', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const engine = mockEngine();
    engine.reply = null;
    const promise = controller(engine, 10).requestMove(AFTER_E4, new AbortController().signal);
    let move: string | undefined;
    void promise.then((m) => (move = m));
    await vi.advanceTimersByTimeAsync(2000 + ENGINE_GRACE_MS - 1);
    expect(move).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(move).toMatch(/^[a-h][1-8][a-h][1-8]$/);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('replaces an illegal engine move with a random legal one', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const engine = mockEngine();
    engine.reply = ['bestmove e2e4'];
    const move = await play(controller(engine, 10));
    expect(move).not.toBe('e2e4');
    expect(move).toMatch(/^[a-h][1-8][a-h][1-8]$/);
  });

  it('stops on abort, rejects, then ignores the stale bestmove', async () => {
    const engine = mockEngine();
    engine.reply = null;
    const c = controller(engine, 10);
    const abort = new AbortController();
    const first = c.requestMove(AFTER_E4, abort.signal);
    abort.abort();
    await expect(first).rejects.toSatisfy(isAbortError);
    expect(engine.sent.at(-1)).toBe('stop');

    const second = c.requestMove(AFTER_E4, new AbortController().signal);
    engine.emit('bestmove e7e6');
    engine.emit('bestmove d7d5');
    await vi.advanceTimersByTimeAsync(10);
    await expect(second).resolves.toBe('d7d5');
  });

  it('is deterministic for a seed', async () => {
    const run = async (): Promise<string> => {
      const engine = mockEngine();
      engine.reply = [
        'info depth 1 multipv 1 score cp 30 pv e7e5',
        'info depth 1 multipv 2 score cp 20 pv c7c5',
        'info depth 1 multipv 3 score cp 10 pv e7e6',
        'bestmove e7e5',
      ];
      return play(controller(engine, 1, 1234));
    };
    expect(await run()).toBe(await run());
  });

  it('discards a stale bestmove that arrives between requests', async () => {
    const engine = mockEngine();
    engine.reply = null;
    const c = controller(engine, 10);
    const abort = new AbortController();
    const first = c.requestMove(AFTER_E4, abort.signal);
    abort.abort();
    await expect(first).rejects.toSatisfy(isAbortError);
    engine.emit('info depth 3 multipv 1 score cp 10 pv e7e6');
    engine.emit('bestmove e7e6');

    const second = c.requestMove(AFTER_E4, new AbortController().signal);
    engine.emit('bestmove c7c5');
    await vi.advanceTimersByTimeAsync(10);
    await expect(second).resolves.toBe('c7c5');
  });
});
