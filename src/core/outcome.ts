import type { Game } from './game';
import { opposite, type Color, type Outcome } from './types';

function winFor(winner: Color, reason: Outcome['reason']): Outcome {
  return { result: winner === 'w' ? '1-0' : '0-1', reason, winner };
}

function draw(reason: Outcome['reason']): Outcome {
  return { result: '1/2-1/2', reason };
}

/** Outcome decided by the position alone, or null while play continues (FR-19). */
export function detectBoardOutcome(game: Game): Outcome | null {
  if (game.isCheckmate()) return winFor(opposite(game.turn), 'checkmate');
  if (game.isStalemate()) return draw('stalemate');
  if (game.isInsufficientMaterial()) return draw('insufficient');
  if (game.isThreefoldRepetition()) return draw('threefold');
  if (game.isFiftyMoveDraw()) return draw('fifty-move');
  return null;
}

/** True when `color` has only a bare king, king + bishop, or king + knight. */
export function cannotMate(game: Game, color: Color): boolean {
  const others = game.pieces().filter((p) => p.color === color && p.type !== 'k');
  if (others.length === 0) return true;
  const only = others[0];
  return others.length === 1 && only !== undefined && (only.type === 'b' || only.type === 'n');
}

/** FR-17: the flagged side loses unless the opponent cannot mate. */
export function timeoutOutcome(flagged: Color, game: Game): Outcome {
  const opponent = opposite(flagged);
  return cannotMate(game, opponent) ? draw('timeout-vs-insufficient') : winFor(opponent, 'timeout');
}

export function resignationOutcome(resigning: Color): Outcome {
  return winFor(opposite(resigning), 'resignation');
}

export function agreementOutcome(): Outcome {
  return draw('agreement');
}
