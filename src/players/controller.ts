import type { UciMove } from '../core/types';

export interface MoveRequest {
  /** Position the game started from (the standard start unless loaded from a FEN). */
  startFen: string;
  fen: string;
  movesUci: UciMove[];
  myClockMs: number;
  incrementMs: number;
}

/**
 * Decides moves for one colour. A future RemoteController (online play) implements the same
 * interface; nothing else needs to change.
 */
export interface PlayerController {
  readonly kind: 'human' | 'engine';
  /**
   * Called when it is this colour's turn; resolves with the chosen move. Must stop work and
   * reject with an AbortError when `signal` aborts.
   */
  requestMove(ctx: MoveRequest, signal: AbortSignal): Promise<UciMove>;
  dispose(): void;
}

export function abortError(): DOMException {
  return new DOMException('The move request was aborted.', 'AbortError');
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}
