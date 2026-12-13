import type { MoveRecord, PlacedPiece } from './game';
import type { Color, PieceType } from './types';

export const PIECE_VALUES: Readonly<Record<PieceType, number>> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const DISPLAY_ORDER: readonly PieceType[] = ['q', 'r', 'b', 'n', 'p'];

export interface Captures {
  /** Pieces each side has captured (the opponent's pieces), most valuable first. */
  w: PieceType[];
  b: PieceType[];
}

function sortForDisplay(types: PieceType[]): PieceType[] {
  return types.sort((a, b) => DISPLAY_ORDER.indexOf(a) - DISPLAY_ORDER.indexOf(b));
}

export function capturedPieces(history: readonly MoveRecord[]): Captures {
  const captures: Captures = { w: [], b: [] };
  for (const move of history) {
    if (move.captured) captures[move.color].push(move.captured);
  }
  return { w: sortForDisplay(captures.w), b: sortForDisplay(captures.b) };
}

/** Material on the board, White minus Black (pawn 1, knight 3, bishop 3, rook 5, queen 9). */
export function materialBalance(pieces: readonly PlacedPiece[]): number {
  let balance = 0;
  for (const piece of pieces) {
    balance += (piece.color === 'w' ? 1 : -1) * PIECE_VALUES[piece.type];
  }
  return balance;
}

/** The side ahead and by how much, or null when material is level (FR-13). */
export function materialLead(
  pieces: readonly PlacedPiece[],
): { color: Color; amount: number } | null {
  const balance = materialBalance(pieces);
  if (balance === 0) return null;
  return { color: balance > 0 ? 'w' : 'b', amount: Math.abs(balance) };
}
