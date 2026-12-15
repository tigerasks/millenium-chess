import { Clock, baseTimeMs, incrementMs } from '../core/clock';
import { Game, START_FEN, type MoveRecord } from '../core/game';
import {
  agreementOutcome,
  detectBoardOutcome,
  resignationOutcome,
  timeoutOutcome,
} from '../core/outcome';
import { buildPgn } from '../core/pgn';
import type { RandomSource } from '../core/random';
import { getRank } from '../core/ranks';
import type { SavedGame } from '../core/storage';
import {
  opposite,
  type ClockSnapshot,
  type Color,
  type GameConfig,
  type Outcome,
  type UciMove,
} from '../core/types';
import type { EngineClient } from '../engine/worker-client';
import { isAbortError, type PlayerController } from '../players/controller';
import { EngineController } from '../players/engine';
import { HumanController } from '../players/human';

export const LOW_TIME_MS = 10_000;

export type SessionStatus = 'playing' | 'over';

export interface SessionState {
  fen: string;
  turn: Color;
  history: readonly MoveRecord[];
  lastMove?: MoveRecord;
  clock: ClockSnapshot;
  runningClock: Color | null;
  clockStarted: boolean;
  status: SessionStatus;
  outcome?: Outcome;
  inCheck: boolean;
  /** The side with a pending draw offer (FR-22). */
  drawOffer?: Color;
  drawOfferBlocked: Record<Color, boolean>;
  /** Board turned by the Flip button (FR-26, computer games only). */
  flipped: boolean;
  paused: boolean;
}

export interface SessionEvents {
  change: SessionState;
  move: MoveRecord;
  gameOver: Outcome;
  lowTime: Color;
}

export interface SessionDeps {
  now: () => number;
  random: RandomSource;
  /** Required for games against the computer. */
  engine?: EngineClient | null;
  /** Page URL without query string, for the PGN Site tag. */
  site?: string;
  /** Duellist names per colour, for PGN player names in local games (FR-29). */
  duellistNames?: Record<Color, string>;
  /** Receives the game to save after each change, and a clear when it ends (FR-25). */
  persist?: GamePersistence;
}

export interface GamePersistence {
  save(game: Omit<SavedGame, 'savedAt'>): void;
  clear(): void;
}

type Listener<K extends keyof SessionEvents> = (event: SessionEvents[K]) => void;
type ListenerMap = { [K in keyof SessionEvents]: Set<Listener<K>> };

function createControllers(config: GameConfig, deps: SessionDeps): Record<Color, PlayerController> {
  const computer = config.computer;
  if (config.mode !== 'computer' || !computer) {
    return { w: new HumanController(), b: new HumanController() };
  }
  if (!deps.engine) throw new Error('A game against the computer needs an engine');
  const engine = new EngineController(deps.engine, getRank(computer.rank), {
    random: deps.random,
    now: deps.now,
  });
  const human = new HumanController();
  return computer.humanColor === 'w' ? { w: human, b: engine } : { w: engine, b: human };
}

/** Owns one game. The only thing that changes game state; the UI calls it and listens. */
export class GameSession {
  readonly config: GameConfig;
  private readonly deps: SessionDeps;
  private game: Game;
  private readonly clock: Clock;
  private readonly controllers: Record<Color, PlayerController>;
  private status: SessionStatus = 'playing';
  private outcome: Outcome | undefined;
  private clockStarted = false;
  private lowTimeWarned: Record<Color, boolean> = { w: false, b: false };
  private drawOffer: Color | undefined;
  private drawOfferBlocked: Record<Color, boolean> = { w: false, b: false };
  private flipped = false;
  private paused = false;
  /** Clock values just after each ply; index 0 is the starting position (02 §5.3). */
  private clockSnapshots: ClockSnapshot[];
  private request: AbortController | null = null;
  private flagTimer: ReturnType<typeof setTimeout> | null = null;
  private lowTimeTimer: ReturnType<typeof setTimeout> | null = null;
  private started = false;
  private disposed = false;
  private readonly listeners: ListenerMap = {
    change: new Set(),
    move: new Set(),
    gameOver: new Set(),
    lowTime: new Set(),
  };

  /** Starts a new game, or resumes `restore` in the paused state (FR-25). */
  constructor(config: GameConfig, deps: SessionDeps, restore?: SavedGame) {
    this.config = config;
    this.deps = deps;
    this.game = new Game();
    this.clock = Clock.fromTimeControl(config.timeControl);
    this.clockSnapshots = [this.clock.snapshot(deps.now())];
    if (restore) {
      const game = Game.fromMoves(restore.movesUci);
      if (!game) throw new Error('Saved game contains an illegal move');
      this.game = game;
      this.clockSnapshots = restore.clockSnapshots.map((s) => ({ ...s }));
      this.clock.restore(restore.currentClock);
      this.clockStarted = restore.clockStarted;
      this.lowTimeWarned = { ...restore.lowTimeWarned };
      this.flipped = restore.flipped;
      this.drawOfferBlocked = { ...restore.drawOfferBlocked };
      this.paused = true;
    }
    this.controllers = createControllers(config, deps);
  }

  /** False for Unlimited time (FR-39): the clock never runs. */
  get timed(): boolean {
    return this.config.timeControl !== 'unlimited';
  }

  get state(): SessionState {
    const now = this.deps.now();
    const state: SessionState = {
      fen: this.game.fen,
      turn: this.game.turn,
      history: this.game.history,
      clock: this.clock.snapshot(now),
      runningClock: this.clock.running,
      clockStarted: this.clockStarted,
      status: this.status,
      inCheck: this.game.inCheck(),
      drawOfferBlocked: { ...this.drawOfferBlocked },
      flipped: this.flipped,
      paused: this.paused,
    };
    const lastMove = this.game.lastMove;
    if (lastMove) state.lastMove = lastMove;
    if (this.outcome) state.outcome = this.outcome;
    if (this.drawOffer) state.drawOffer = this.drawOffer;
    return state;
  }

  /** The underlying game, for read-only queries such as legal targets. */
  get position(): Game {
    return this.game;
  }

  controllerKind(color: Color): PlayerController['kind'] {
    return this.controllers[color].kind;
  }

  on<K extends keyof SessionEvents>(event: K, fn: Listener<K>): () => void {
    this.listeners[event].add(fn);
    return () => this.listeners[event].delete(fn);
  }

  start(): void {
    if (this.started || this.disposed) return;
    this.started = true;
    this.requestNextMove();
    this.emitChange();
    this.persist();
  }

  /** True when a human may move the side to move right now (FR-8). */
  canHumanMove(): boolean {
    return (
      this.started &&
      this.status === 'playing' &&
      !this.paused &&
      this.controllers[this.game.turn].kind === 'human'
    );
  }

  /** Applies a human move. Returns false if it is illegal or not allowed now. */
  submitHumanMove(move: UciMove): boolean {
    if (!this.canHumanMove() || !this.game.isLegal(move)) return false;
    return this.applyMove(move);
  }

  /**
   * FR-23: locally one move; vs Computer back to the human's turn, available once the human has
   * moved.
   */
  canUndo(): boolean {
    if (this.status !== 'playing' || this.game.plyCount === 0) return false;
    if (this.config.mode === 'local') return true;
    return this.game.history.some((m) => this.controllers[m.color].kind === 'human');
  }

  undo(): void {
    if (!this.canUndo()) return;
    this.cancelRequest();
    this.clearTimers();
    this.game.undo();
    if (this.config.mode === 'computer') {
      while (this.controllers[this.game.turn].kind !== 'human' && this.game.plyCount > 0) {
        this.game.undo();
      }
    }
    const ply = this.game.plyCount;
    this.clockSnapshots.length = ply + 1;
    this.clock.restore(this.clockSnapshots[ply] as ClockSnapshot);
    this.clockStarted = ply > 0;
    if (this.clockStarted && !this.paused && this.timed) {
      this.clock.start(this.game.turn, this.deps.now());
    }
    this.drawOffer = undefined;
    this.scheduleTimers();
    this.requestNextMove();
    this.emitChange();
    this.persist();
  }

  canPause(): boolean {
    return this.status === 'playing' && !this.paused;
  }

  /** FR-24: freezes both clocks and cancels any computer search. */
  pause(): void {
    if (!this.canPause()) return;
    this.paused = true;
    this.clock.stop(this.deps.now());
    this.cancelRequest();
    this.clearTimers();
    this.emitChange();
    this.persist();
  }

  /** The side to move's clock continues; a computer to move starts a fresh search. */
  resume(): void {
    if (!this.paused || this.status !== 'playing') return;
    this.paused = false;
    if (this.clockStarted && this.timed) this.clock.start(this.game.turn, this.deps.now());
    this.scheduleTimers();
    this.requestNextMove();
    this.emitChange();
    this.persist();
  }

  /** FR-26: turns the board 180°; computer games only. */
  flip(): void {
    if (this.config.mode !== 'computer') return;
    this.flipped = !this.flipped;
    this.emitChange();
    this.persist();
  }

  /** FR-21: vs Computer only the human may resign. */
  canResign(color: Color): boolean {
    return this.status === 'playing' && this.controllers[color].kind === 'human';
  }

  resign(color: Color): void {
    if (!this.canResign(color)) return;
    this.endGame(resignationOutcome(color));
  }

  /** FR-22: local games only; one pending offer; blocked after a withdrawn offer. */
  canOfferDraw(color: Color): boolean {
    return (
      this.config.mode === 'local' &&
      this.status === 'playing' &&
      this.drawOffer === undefined &&
      !this.drawOfferBlocked[color]
    );
  }

  offerDraw(color: Color): void {
    if (!this.canOfferDraw(color)) return;
    this.drawOffer = color;
    this.emitChange();
  }

  /** The opponent of the offering side accepts or declines. */
  respondDraw(accept: boolean): void {
    const offeredBy = this.drawOffer;
    if (offeredBy === undefined || this.status !== 'playing') return;
    if (accept) {
      this.drawOffer = undefined;
      this.endGame(agreementOutcome());
      return;
    }
    this.withdrawDrawOffer();
    this.emitChange();
    this.persist();
  }

  /** Re-checks the running clock; the UI calls this every frame as a guard. */
  checkTime(): void {
    if (this.status !== 'playing') return;
    const running = this.clock.running;
    if (running === null) return;
    const remaining = this.clock.remaining(running, this.deps.now());
    if (remaining <= 0) {
      this.endGame(timeoutOutcome(running, this.game));
    } else if (remaining < LOW_TIME_MS && !this.lowTimeWarned[running]) {
      this.lowTimeWarned[running] = true;
      this.emit('lowTime', running);
    }
  }

  /** Test hook: sets both clocks; the running side keeps running from now. */
  setClock(snapshot: ClockSnapshot): void {
    const running = this.clock.running;
    this.clock.restore(snapshot);
    if (running !== null) this.clock.start(running, this.deps.now());
    this.scheduleTimers();
    this.emitChange();
  }

  /** Test hook: restarts the current game from a FEN with fresh clocks. */
  loadPosition(fen: string = START_FEN): void {
    this.cancelRequest();
    this.clearTimers();
    this.game = new Game(fen);
    const base = baseTimeMs(this.config.timeControl);
    this.clock.restore({ wMs: base, bMs: base });
    this.clockSnapshots = [{ wMs: base, bMs: base }];
    this.status = 'playing';
    this.outcome = undefined;
    this.clockStarted = false;
    this.lowTimeWarned = { w: false, b: false };
    this.drawOffer = undefined;
    this.drawOfferBlocked = { w: false, b: false };
    this.requestNextMove();
    this.emitChange();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelRequest();
    this.clearTimers();
    this.controllers.w.dispose();
    this.controllers.b.dispose();
    for (const set of Object.values(this.listeners)) set.clear();
  }

  private applyMove(move: UciMove): boolean {
    const record = this.game.apply(move);
    if (!record) return false;
    this.cancelRequest();
    const now = this.deps.now();
    if (this.timed) {
      this.clock.switchAfterMove(record.color, incrementMs(this.config.timeControl), now);
    }
    this.clockSnapshots.push(this.clock.snapshot(now));
    this.clockStarted = true;
    if (this.drawOffer === opposite(record.color)) this.withdrawDrawOffer();
    this.drawOfferBlocked[record.color] = false;
    this.emit('move', record);
    const outcome = detectBoardOutcome(this.game);
    if (outcome) {
      this.endGame(outcome);
      return true;
    }
    this.scheduleTimers();
    this.requestNextMove();
    this.emitChange();
    this.persist();
    return true;
  }

  /** FR-29: the game so far as PGN, with ECO/Opening tags when `opening` is given. */
  exportPgn(date: Date, opening?: { eco: string; name: string } | null): string {
    return buildPgn({
      config: this.config,
      sans: this.game.history.map((m) => m.san),
      outcome: this.outcome,
      site: this.deps.site ?? '',
      names: this.deps.duellistNames,
      opening,
      date,
    });
  }

  /** The game as saved: everything needed to resume it (02 §6). */
  toSaved(): Omit<SavedGame, 'savedAt'> {
    return {
      schemaVersion: 2,
      config: this.config,
      movesUci: this.game.movesUci,
      clockSnapshots: this.clockSnapshots.map((s) => ({ ...s })),
      currentClock: this.clock.snapshot(this.deps.now()),
      clockStarted: this.clockStarted,
      lowTimeWarned: { ...this.lowTimeWarned },
      flipped: this.flipped,
      drawOfferBlocked: { ...this.drawOfferBlocked },
    };
  }

  private persist(): void {
    if (this.disposed || !this.deps.persist) return;
    if (this.status === 'over') this.deps.persist.clear();
    else this.deps.persist.save(this.toSaved());
  }

  private withdrawDrawOffer(): void {
    const offeredBy = this.drawOffer;
    if (offeredBy === undefined) return;
    this.drawOffer = undefined;
    this.drawOfferBlocked[offeredBy] = true;
  }

  private endGame(outcome: Outcome): void {
    if (this.status === 'over') return;
    this.status = 'over';
    this.outcome = outcome;
    this.drawOffer = undefined;
    this.clock.stop(this.deps.now());
    this.cancelRequest();
    this.clearTimers();
    this.emit('gameOver', outcome);
    this.emitChange();
    this.persist();
  }

  private requestNextMove(): void {
    if (this.status !== 'playing' || this.paused || this.disposed) return;
    this.cancelRequest();
    const color = this.game.turn;
    const request = new AbortController();
    this.request = request;
    const ctx = {
      startFen: this.game.startFen,
      fen: this.game.fen,
      movesUci: this.game.movesUci,
      // Unlimited time: no clock, so the engine thinks for its rank's cap (02 §7.3).
      myClockMs: this.timed ? this.clock.remaining(color, this.deps.now()) : Infinity,
      incrementMs: incrementMs(this.config.timeControl),
    };
    this.controllers[color].requestMove(ctx, request.signal).then(
      (move) => {
        if (request.signal.aborted || this.request !== request) return;
        if (!this.applyMove(move)) {
          console.warn(`Controller for ${color} returned an illegal move: ${move}`);
        }
      },
      (error: unknown) => {
        if (!isAbortError(error)) console.error(error);
      },
    );
  }

  private cancelRequest(): void {
    const request = this.request;
    this.request = null;
    request?.abort();
  }

  private scheduleTimers(): void {
    this.clearTimers();
    const running = this.clock.running;
    if (running === null || this.status !== 'playing') return;
    const remaining = this.clock.remaining(running, this.deps.now());
    this.flagTimer = setTimeout(() => this.onTimer(), remaining);
    if (!this.lowTimeWarned[running]) {
      this.lowTimeTimer = setTimeout(
        () => this.onTimer(),
        Math.max(0, remaining - LOW_TIME_MS + 1),
      );
    }
  }

  private onTimer(): void {
    this.checkTime();
    this.scheduleTimers();
  }

  private clearTimers(): void {
    if (this.flagTimer !== null) clearTimeout(this.flagTimer);
    if (this.lowTimeTimer !== null) clearTimeout(this.lowTimeTimer);
    this.flagTimer = null;
    this.lowTimeTimer = null;
  }

  private emitChange(): void {
    this.emit('change', this.state);
  }

  private emit<K extends keyof SessionEvents>(event: K, payload: SessionEvents[K]): void {
    for (const fn of this.listeners[event]) fn(payload);
  }
}
