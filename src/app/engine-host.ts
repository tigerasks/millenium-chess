import { WorkerEngine, type EngineClient } from '../engine/worker-client';

export type EngineStatus = 'loading' | 'ready' | 'failed';

/** Loads the engine in the background at boot and shares it between games (FR-33). */
export class EngineHost {
  private engine: WorkerEngine | null = null;
  private loading: Promise<EngineClient | null> = Promise.resolve(null);
  status: EngineStatus = 'loading';
  private scriptOverride: string | undefined;

  constructor(private readonly baseUrl: string) {}

  /** Starts (or restarts) loading. `scriptOverride` lets tests point at a missing file. */
  start(scriptOverride?: string): void {
    this.scriptOverride = scriptOverride;
    this.engine?.terminate();
    this.engine = null;
    this.status = 'loading';
    const options: Parameters<typeof WorkerEngine.load>[0] = { baseUrl: this.baseUrl };
    if (scriptOverride) options.scriptOverride = scriptOverride;
    const attempt = WorkerEngine.load(options).then(
      (engine) => {
        if (this.loading !== attempt) {
          engine.terminate();
          return null;
        }
        this.engine = engine;
        this.status = 'ready';
        if (!['UCI_LimitStrength', 'UCI_Elo', 'MultiPV'].every((o) => engine.options.has(o))) {
          console.warn('Engine lacks UCI_LimitStrength/UCI_Elo/MultiPV; using fallback strengths.');
        }
        return engine as EngineClient;
      },
      (error: unknown) => {
        if (this.loading === attempt) {
          this.status = 'failed';
          console.warn('The computer opponent could not be loaded.', error);
        }
        return null;
      },
    );
    this.loading = attempt;
  }

  /**
   * Resolves with the engine once loading settles, or null if it failed. A load that already
   * failed (for example a flaky network) is retried first.
   */
  ready(): Promise<EngineClient | null> {
    if (this.status === 'failed') this.start(this.scriptOverride);
    return this.loading;
  }
}
