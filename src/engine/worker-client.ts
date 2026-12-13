import { parseOptionName } from './uci';

/** A UCI engine speaking line by line. Implemented by the Web Worker engine and by test mocks. */
export interface EngineClient {
  /** Option names the engine advertised before `uciok`. */
  readonly options: ReadonlySet<string>;
  send(command: string): void;
  onLine(listener: (line: string) => void): () => void;
}

export const ENGINE_INIT_TIMEOUT_MS = 10_000;

/** Stockfish running in a Web Worker (02 §7.1). */
export class WorkerEngine implements EngineClient {
  readonly options = new Set<string>();
  private readonly listeners = new Set<(line: string) => void>();

  private constructor(private readonly worker: Worker) {
    worker.addEventListener('message', (event: MessageEvent<unknown>) => {
      const data = typeof event.data === 'string' ? event.data : String(event.data);
      for (const line of data.split('\n')) {
        for (const listener of [...this.listeners]) listener(line);
      }
    });
  }

  send(command: string): void {
    this.worker.postMessage(command);
  }

  onLine(listener: (line: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  terminate(): void {
    this.worker.terminate();
    this.listeners.clear();
  }

  /**
   * Loads the engine named by `engine/engine.json`, runs the `uci`/`isready` handshake and
   * resolves once it is ready. Rejects on any failure or after `timeoutMs`.
   */
  static async load(options: {
    baseUrl: string;
    timeoutMs?: number;
    scriptOverride?: string;
  }): Promise<WorkerEngine> {
    const timeoutMs = options.timeoutMs ?? ENGINE_INIT_TIMEOUT_MS;
    let worker: Worker | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('Engine initialisation timed out')), timeoutMs);
    });

    const init = async (): Promise<WorkerEngine> => {
      let script = options.scriptOverride;
      if (!script) {
        const response = await fetch(`${options.baseUrl}engine/engine.json`);
        if (!response.ok) throw new Error(`engine.json: HTTP ${response.status}`);
        const manifest: unknown = await response.json();
        const name =
          typeof manifest === 'object' && manifest !== null
            ? (manifest as Record<string, unknown>)['script']
            : undefined;
        if (typeof name !== 'string') throw new Error('engine.json has no script');
        script = name;
      }
      const created = new Worker(`${options.baseUrl}engine/${script}`);
      worker = created;
      const engine = new WorkerEngine(created);
      await new Promise<void>((resolve, reject) => {
        created.addEventListener('error', (e) => reject(new Error(`Engine worker: ${e.message}`)));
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
    };

    try {
      return await Promise.race([init(), timeout]);
    } catch (error) {
      (worker as Worker | null)?.terminate();
      throw error;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }
}
