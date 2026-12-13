import { seededRandom, type RandomSource } from '../core/random';
import type { GameSession } from './session';

/** Hooks for end-to-end tests. Only bundled when VITE_TEST_HOOKS=1 (02 §12). */
export interface TestHooks {
  readonly session: GameSession | null;
  setRandomSeed(seed: number): void;
  setClock(wMs: number, bMs: number): void;
  loadPosition(fen: string): void;
  /** Makes the engine (re)initialise from a missing script, so it fails (FR-33). */
  failEngine(): void;
}

declare global {
  interface Window {
    __mc?: TestHooks;
  }
}

export function installTestHooks(deps: {
  getSession: () => GameSession | null;
  setRandom: (random: RandomSource) => void;
  failEngine: () => void;
}): void {
  window.__mc = {
    get session() {
      return deps.getSession();
    },
    setRandomSeed: (seed) => deps.setRandom(seededRandom(seed)),
    setClock: (wMs, bMs) => deps.getSession()?.setClock({ wMs, bMs }),
    loadPosition: (fen) => deps.getSession()?.loadPosition(fen),
    failEngine: () => deps.failEngine(),
  };
}
