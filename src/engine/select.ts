import { pickRandom, type RandomSource } from '../core/random';
import type { UciMove } from '../core/types';
import { scoreValue, type InfoLine } from './uci';

export interface WeakenedChoice {
  /** Engine lines from the finished (or stopped) search. */
  lines: readonly InfoLine[];
  legalMoves: readonly UciMove[];
  randomMoveChance: number;
  pickFromTop: number;
  random: RandomSource;
}

/**
 * Weakened move selection (02 §7.3): with probability `randomMoveChance` play any legal move,
 * otherwise a uniformly random choice among the top N engine lines.
 */
export function selectWeakenedMove(choice: WeakenedChoice): UciMove | null {
  if (choice.legalMoves.length === 0) return null;
  if (choice.random() < choice.randomMoveChance) {
    return pickRandom(choice.random, choice.legalMoves) ?? null;
  }
  const legal = new Set(choice.legalMoves);
  const top = [...choice.lines]
    .filter((line) => legal.has(line.move))
    .sort((a, b) => scoreValue(b.score) - scoreValue(a.score))
    .slice(0, Math.max(1, choice.pickFromTop))
    .map((line) => line.move);
  return pickRandom(choice.random, top) ?? pickRandom(choice.random, choice.legalMoves) ?? null;
}
