import { Game, START_FEN } from '../core/game';
import { pickRandom, randomInt, type RandomSource } from '../core/random';
import { HUMAN_FEEL_DELAY_MS, moveBudgetMs, type EngineSettings, type Rank } from '../core/ranks';
import type { UciMove } from '../core/types';
import { selectWeakenedMove } from '../engine/select';
import { InfoCollector, parseBestMove, parseInfo } from '../engine/uci';
import type { EngineClient } from '../engine/worker-client';
import { abortError, type MoveRequest, type PlayerController } from './controller';

/** Extra time the engine gets beyond its budget before the random-move fallback (FR-33). */
export const ENGINE_GRACE_MS = 5000;

const STRENGTH_OPTIONS = ['UCI_LimitStrength', 'UCI_Elo'];

type Method =
  | { kind: 'weakened'; depth: number; multiPv: number; randomMoveChance: number; top: number }
  | { kind: 'movetime'; options: string[] };

/** Resolves a rank's settings against what the engine supports (02 §7.1–7.2). */
export function engineMethod(settings: EngineSettings, options: ReadonlySet<string>): Method {
  switch (settings.method) {
    case 'weakened':
      return {
        kind: 'weakened',
        depth: settings.depth,
        multiPv: settings.multiPv,
        randomMoveChance: settings.randomMoveChance,
        top: settings.pickFromTop,
      };
    case 'limited':
      if (!STRENGTH_OPTIONS.every((o) => options.has(o))) {
        return {
          kind: 'weakened',
          depth: settings.fallbackDepth,
          multiPv: 1,
          randomMoveChance: 0,
          top: 1,
        };
      }
      return {
        kind: 'movetime',
        options: [
          'setoption name UCI_LimitStrength value true',
          `setoption name UCI_Elo value ${settings.elo}`,
          'setoption name MultiPV value 1',
        ],
      };
    case 'full':
      return {
        kind: 'movetime',
        options: ['setoption name UCI_LimitStrength value false', 'setoption name MultiPV value 1'],
      };
  }
}

/** Commands sent at the start of every game for a rank. */
export function newGameCommands(method: Method, options: ReadonlySet<string>): string[] {
  const commands = ['ucinewgame'];
  if (method.kind === 'weakened') {
    if (options.has('UCI_LimitStrength')) {
      commands.push('setoption name UCI_LimitStrength value false');
    }
    commands.push(`setoption name MultiPV value ${method.multiPv}`);
  } else {
    commands.push(...method.options);
  }
  commands.push('isready');
  return commands;
}

export function positionCommand(startFen: string, moves: readonly UciMove[]): string {
  const base = startFen === START_FEN ? 'position startpos' : `position fen ${startFen}`;
  return moves.length > 0 ? `${base} moves ${moves.join(' ')}` : base;
}

export interface EngineControllerDeps {
  random: RandomSource;
  now: () => number;
  /** Wait 400–1200 ms before showing weakened ranks' moves (default true). */
  humanFeelDelay?: boolean;
}

/** Plays moves for one colour using the engine, at the strength of a rank (02 §7). */
export class EngineController implements PlayerController {
  readonly kind = 'engine';
  private readonly method: Method;
  private gameStarted = false;
  /** Searches that were stopped early; their `bestmove` must be ignored. */
  private staleBestMoves = 0;
  private searching = false;
  private cleanup: (() => void) | null = null;
  /** Line handler of the request in progress, if any. */
  private activeLine: ((line: string) => void) | null = null;
  private readonly offEngine: () => void;

  constructor(
    private readonly engine: EngineClient,
    private readonly rank: Rank,
    private readonly deps: EngineControllerDeps,
  ) {
    this.method = engineMethod(rank.engine, engine.options);
    // One permanent listener, so output of abandoned searches is discarded even when it arrives
    // between requests.
    this.offEngine = engine.onLine((line) => this.routeLine(line));
  }

  private routeLine(line: string): void {
    if (this.staleBestMoves > 0) {
      if (parseBestMove(line) !== undefined) this.staleBestMoves--;
      return;
    }
    this.activeLine?.(line);
  }

  requestMove(ctx: MoveRequest, signal: AbortSignal): Promise<UciMove> {
    if (signal.aborted) return Promise.reject(abortError());
    this.cleanup?.();

    if (!this.gameStarted) {
      this.gameStarted = true;
      for (const command of newGameCommands(this.method, this.engine.options)) {
        this.engine.send(command);
      }
    }

    const turnStarted = this.deps.now();
    const legalMoves = new Game(ctx.fen).legalMoves();
    const budget = moveBudgetMs(this.rank, ctx.myClockMs, ctx.incrementMs);
    const minDelay =
      this.deps.humanFeelDelay !== false &&
      this.method.kind === 'weakened' &&
      this.rank.engine.method === 'weakened'
        ? randomInt(this.deps.random, HUMAN_FEEL_DELAY_MS.min, HUMAN_FEEL_DELAY_MS.max)
        : 0;
    const collector = new InfoCollector();
    const timers: ReturnType<typeof setTimeout>[] = [];

    return new Promise<UciMove>((resolve, reject) => {
      let settled = false;

      const finish = (): void => {
        settled = true;
        for (const timer of timers) clearTimeout(timer);
        if (this.activeLine === onLine) this.activeLine = null;
        signal.removeEventListener('abort', onAbort);
        this.cleanup = null;
      };

      /** Abandons the search; its bestmove will be ignored. */
      const stopSearch = (): void => {
        if (!this.searching) return;
        this.searching = false;
        this.staleBestMoves++;
        this.engine.send('stop');
      };

      const deliver = (move: UciMove): void => {
        const wait = Math.max(0, minDelay - (this.deps.now() - turnStarted));
        const done = (): void => {
          if (settled) return;
          finish();
          resolve(move);
        };
        if (wait > 0) timers.push(setTimeout(done, wait));
        else done();
      };

      const fallback = (reason: string): void => {
        console.warn(`Computer engine: ${reason}; playing a random legal move.`);
        const move = pickRandom(this.deps.random, legalMoves);
        if (move) deliver(move);
      };

      const onLine = (line: string): void => {
        if (settled) return;
        const best = parseBestMove(line);
        if (best === undefined) {
          if (this.searching) {
            const info = parseInfo(line);
            if (info) collector.add(info);
          }
          return;
        }
        this.searching = false;
        let move: UciMove | null = best;
        if (this.method.kind === 'weakened') {
          move = selectWeakenedMove({
            lines: collector.ranked(),
            legalMoves,
            randomMoveChance: this.method.randomMoveChance,
            pickFromTop: this.method.top,
            random: this.deps.random,
          });
        }
        if (move && legalMoves.includes(move)) deliver(move);
        else fallback(`engine returned ${best ?? 'no move'}`);
      };

      const onAbort = (): void => {
        if (settled) return;
        stopSearch();
        finish();
        reject(abortError());
      };

      this.activeLine = onLine;
      signal.addEventListener('abort', onAbort, { once: true });
      this.cleanup = onAbort;

      this.engine.send(positionCommand(ctx.startFen, ctx.movesUci));
      this.searching = true;
      if (this.method.kind === 'weakened') {
        this.engine.send(`go depth ${this.method.depth}`);
        // Out of budget: stop early and use the lines found so far.
        timers.push(
          setTimeout(() => {
            if (this.searching && !settled) this.engine.send('stop');
          }, budget),
        );
      } else {
        this.engine.send(`go movetime ${budget}`);
      }
      timers.push(
        setTimeout(() => {
          if (settled) return;
          stopSearch();
          fallback(`no move within ${budget + ENGINE_GRACE_MS} ms`);
        }, budget + ENGINE_GRACE_MS),
      );
    });
  }

  dispose(): void {
    this.cleanup?.();
    this.offEngine();
  }
}
