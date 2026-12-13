import type { UciMove } from '../core/types';
import { abortError, type MoveRequest, type PlayerController } from './controller';

/**
 * A human at this device. The UI applies human moves through `GameSession.submitHumanMove`,
 * which aborts this request once the move is made; the promise therefore only ever rejects.
 */
export class HumanController implements PlayerController {
  readonly kind = 'human';

  requestMove(_ctx: MoveRequest, signal: AbortSignal): Promise<UciMove> {
    return new Promise((_resolve, reject) => {
      if (signal.aborted) {
        reject(abortError());
        return;
      }
      signal.addEventListener('abort', () => reject(abortError()), { once: true });
    });
  }

  dispose(): void {}
}
