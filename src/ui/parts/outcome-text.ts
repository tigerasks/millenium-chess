import { SIDE_NAMES } from '../../core/roster';
import type { Color, EndReason, GameConfig, Outcome } from '../../core/types';

const REASONS: Readonly<Record<EndReason, string>> = {
  checkmate: 'by checkmate',
  timeout: 'on time',
  resignation: 'by resignation',
  stalemate: 'by stalemate',
  threefold: 'by repetition',
  'fifty-move': 'by the fifty-move rule',
  insufficient: 'by insufficient material',
  agreement: 'by agreement',
  'timeout-vs-insufficient': 'timeout vs insufficient material',
};

export interface OutcomeText {
  headline: string;
  reason: string;
}

/**
 * FR-35: side names for local games. When both sides play the same duellist, the colour is
 * added, e.g. "Kaiba (White)".
 */
export function sideNames(
  names: Readonly<Record<Color, string>> = SIDE_NAMES,
): Record<Color, string> {
  if (names.w !== names.b) return { w: names.w, b: names.b };
  return { w: `${names.w} (White)`, b: `${names.b} (Black)` };
}

/** Headline and reason for the game-over dialog (FR-20). */
export function describeOutcome(
  outcome: Outcome,
  config: GameConfig,
  names: Readonly<Record<Color, string>> = SIDE_NAMES,
): OutcomeText {
  const reason = REASONS[outcome.reason];
  if (!outcome.winner) return { headline: 'Draw', reason };
  if (config.mode === 'computer' && config.computer) {
    const won = outcome.winner === config.computer.humanColor;
    return { headline: won ? 'You win' : 'You lose', reason };
  }
  return { headline: `${sideNames(names)[outcome.winner]} wins`, reason };
}
