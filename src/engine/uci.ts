import type { UciMove } from '../core/types';

export type Score = { type: 'cp'; value: number } | { type: 'mate'; value: number };

export interface InfoLine {
  depth: number;
  multipv: number;
  score: Score;
  /** First move of the principal variation. */
  move: UciMove;
}

const MATE_SCORE = 100_000;

/** Numeric score for ranking: mate +n → 100000 − n, mate −n → −100000 + n (02 §7.3). */
export function scoreValue(score: Score): number {
  if (score.type === 'cp') return score.value;
  return score.value > 0 ? MATE_SCORE - score.value : -MATE_SCORE - score.value;
}

/** Parses an `info` line that carries a depth, score and pv; returns null otherwise. */
export function parseInfo(line: string): InfoLine | null {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'info') return null;
  let depth: number | undefined;
  let multipv = 1;
  let score: Score | undefined;
  let move: UciMove | undefined;
  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];
    const next = tokens[i + 1];
    if (token === 'depth' && next !== undefined) {
      depth = Number(next);
      i++;
    } else if (token === 'multipv' && next !== undefined) {
      multipv = Number(next);
      i++;
    } else if (token === 'score' && (next === 'cp' || next === 'mate')) {
      const value = Number(tokens[i + 2]);
      if (Number.isFinite(value)) score = { type: next, value };
      i += 2;
    } else if (token === 'pv') {
      move = next;
      break;
    } else if (token === 'string') {
      return null;
    }
  }
  if (depth === undefined || !Number.isFinite(depth) || !score || !move) return null;
  if (!Number.isFinite(multipv)) return null;
  return { depth, multipv, score, move };
}

/**
 * Parses `bestmove`. Returns the move, null for `bestmove (none)`, or undefined when the line is
 * not a bestmove line.
 */
export function parseBestMove(line: string): UciMove | null | undefined {
  const tokens = line.trim().split(/\s+/);
  if (tokens[0] !== 'bestmove') return undefined;
  const move = tokens[1];
  if (!move || move === '(none)' || move === '0000') return null;
  return move;
}

/** Name of an option advertised with `option name <Name> type ...`, or null. */
export function parseOptionName(line: string): string | null {
  const match = /^option name (.+?) type /.exec(line.trim());
  return match?.[1] ?? null;
}

/** Keeps the latest line per multipv index; later (deeper) lines replace earlier ones. */
export class InfoCollector {
  private readonly lines = new Map<number, InfoLine>();

  add(info: InfoLine): void {
    const existing = this.lines.get(info.multipv);
    if (!existing || info.depth >= existing.depth) this.lines.set(info.multipv, info);
  }

  /** Collected lines, best score first. */
  ranked(): InfoLine[] {
    return [...this.lines.values()].sort((a, b) => scoreValue(b.score) - scoreValue(a.score));
  }
}
