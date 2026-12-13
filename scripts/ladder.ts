// Strength ladder for tuning (03 §M9): rank N plays rank N+2 in Node and the scores are printed.
// Not part of CI. Run with `npm run ladder-check -- [--games 10] [--from 1] [--to 8] [--plies 200]`.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import { Game } from '../src/core/game';
import { detectBoardOutcome } from '../src/core/outcome';
import { seededRandom } from '../src/core/random';
import { getRank } from '../src/core/ranks';
import type { Color, RankId } from '../src/core/types';
import { parseOptionName } from '../src/engine/uci';
import type { EngineClient } from '../src/engine/worker-client';
import { EngineController } from '../src/players/engine';

const require = createRequire(import.meta.url);
const MOVE_CLOCK_MS = 30_000; // budget = min(cap, 30 000 / 30) = 1 s per move

/** Stockfish lite as a child process speaking UCI over stdin/stdout. */
class NodeEngine implements EngineClient {
  readonly options = new Set<string>();
  private readonly listeners = new Set<(line: string) => void>();
  private readonly child: ChildProcessWithoutNullStreams;

  private constructor() {
    const { findEngine } = require('stockfish') as { findEngine: (flavour: string) => string };
    this.child = spawn(process.execPath, [findEngine('lite-single')], { stdio: 'pipe' });
    createInterface({ input: this.child.stdout }).on('line', (line) => {
      for (const listener of [...this.listeners]) listener(line);
    });
  }

  static async start(): Promise<NodeEngine> {
    const engine = new NodeEngine();
    await new Promise<void>((resolve) => {
      const off = engine.onLine((line) => {
        const option = parseOptionName(line);
        if (option) engine.options.add(option);
        if (line === 'uciok') engine.send('isready');
        if (line === 'readyok') {
          off();
          resolve();
        }
      });
      engine.send('uci');
    });
    return engine;
  }

  send(command: string): void {
    this.child.stdin.write(`${command}\n`);
  }

  onLine(listener: (line: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  terminate(): void {
    this.child.kill();
  }
}

function deps(random: () => number) {
  // The human-feel delay only slows the ladder down; it does not change strength.
  return { random, now: () => Date.now(), humanFeelDelay: false };
}

/** Plays one game; returns the score for White (1, 0.5 or 0). Unfinished games are draws. */
async function playGame(
  white: RankId,
  black: RankId,
  seed: number,
  maxPlies: number,
): Promise<number> {
  const engines = { w: await NodeEngine.start(), b: await NodeEngine.start() };
  const random = seededRandom(seed);
  const players: Record<Color, EngineController> = {
    w: new EngineController(engines.w, getRank(white), deps(random)),
    b: new EngineController(engines.b, getRank(black), deps(random)),
  };
  const game = new Game();
  try {
    while (game.plyCount < maxPlies) {
      const outcome = detectBoardOutcome(game);
      if (outcome) return outcome.result === '1-0' ? 1 : outcome.result === '0-1' ? 0 : 0.5;
      const move = await players[game.turn].requestMove(
        {
          startFen: game.startFen,
          fen: game.fen,
          movesUci: game.movesUci,
          myClockMs: MOVE_CLOCK_MS,
          incrementMs: 0,
        },
        new AbortController().signal,
      );
      if (!game.apply(move)) throw new Error(`Illegal move ${move}`);
    }
    return 0.5;
  } finally {
    players.w.dispose();
    players.b.dispose();
    engines.w.terminate();
    engines.b.terminate();
  }
}

function option(args: string[], name: string, fallback: number): number {
  const index = args.indexOf(`--${name}`);
  const value = index >= 0 ? Number(args[index + 1]) : Number.NaN;
  return Number.isInteger(value) ? value : fallback;
}

export async function runLadder(args: string[]): Promise<void> {
  const games = option(args, 'games', 10);
  const from = option(args, 'from', 1);
  const to = option(args, 'to', 8);
  const plies = option(args, 'plies', 200);
  console.log(`Ladder: rank N vs N+2, ${games} games per pair, about 1 s per move.\n`);
  for (let low = from; low <= Math.min(to, 8); low++) {
    const high = low + 2;
    let lowScore = 0;
    for (let i = 0; i < games; i++) {
      // Alternate colours so each side plays White half the time.
      const lowIsWhite = i % 2 === 0;
      const whiteScore = await playGame(
        (lowIsWhite ? low : high) as RankId,
        (lowIsWhite ? high : low) as RankId,
        i + 1,
        plies,
      );
      lowScore += lowIsWhite ? whiteScore : 1 - whiteScore;
      process.stdout.write('.');
    }
    const lowName = getRank(low as RankId).name;
    const highName = getRank(high as RankId).name;
    process.stdout.write('\n');
    console.log(`${lowName} vs ${highName}: ${lowScore} – ${games - lowScore} (${low} vs ${high})`);
  }
}
