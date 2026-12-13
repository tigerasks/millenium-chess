import { Chess, DEFAULT_POSITION, type Move } from 'chess.js';
import type { Color, Piece, PieceType, PromotionPiece, Square, UciMove } from './types';

export const START_FEN = DEFAULT_POSITION;

export interface MoveRecord {
  uci: UciMove;
  san: string;
  color: Color;
  piece: PieceType;
  from: Square;
  to: Square;
  captured?: PieceType;
  promotion?: PromotionPiece;
  isCapture: boolean;
  isCastle: boolean;
  isEnPassant: boolean;
  isCheck: boolean;
  isCheckmate: boolean;
  fenAfter: string;
}

export interface LegalTarget {
  to: Square;
  isCapture: boolean;
  isPromotion: boolean;
}

export interface PlacedPiece extends Piece {
  square: Square;
}

const UCI_PATTERN = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

export function parseUci(
  uci: UciMove,
): { from: Square; to: Square; promotion?: PromotionPiece } | null {
  const match = UCI_PATTERN.exec(uci);
  if (!match) return null;
  const [, from, to, promotion] = match;
  if (!from || !to) return null;
  return promotion ? { from, to, promotion: promotion as PromotionPiece } : { from, to };
}

function toRecord(move: Move, chess: Chess): MoveRecord {
  const record: MoveRecord = {
    uci: move.lan,
    san: move.san,
    color: move.color,
    piece: move.piece,
    from: move.from,
    to: move.to,
    isCapture: move.isCapture() || move.isEnPassant(),
    isCastle: move.isKingsideCastle() || move.isQueensideCastle(),
    isEnPassant: move.isEnPassant(),
    isCheck: chess.inCheck(),
    isCheckmate: chess.isCheckmate(),
    fenAfter: move.after,
  };
  if (move.captured) record.captured = move.captured;
  if (move.promotion) record.promotion = move.promotion as PromotionPiece;
  return record;
}

/** A chess game: wraps chess.js and keeps a history of applied moves. */
export class Game {
  readonly startFen: string;
  private readonly chess: Chess;
  private readonly records: MoveRecord[] = [];

  constructor(startFen: string = START_FEN) {
    this.chess = new Chess(startFen);
    this.startFen = this.chess.fen();
  }

  /** Replays moves from a start position; returns null if any move is illegal. */
  static fromMoves(moves: readonly UciMove[], startFen: string = START_FEN): Game | null {
    let game: Game;
    try {
      game = new Game(startFen);
    } catch {
      return null;
    }
    for (const uci of moves) {
      if (!game.apply(uci)) return null;
    }
    return game;
  }

  get fen(): string {
    return this.chess.fen();
  }

  get turn(): Color {
    return this.chess.turn();
  }

  get history(): readonly MoveRecord[] {
    return this.records;
  }

  get lastMove(): MoveRecord | undefined {
    return this.records[this.records.length - 1];
  }

  get movesUci(): UciMove[] {
    return this.records.map((r) => r.uci);
  }

  get plyCount(): number {
    return this.records.length;
  }

  inCheck(): boolean {
    return this.chess.inCheck();
  }

  isCheckmate(): boolean {
    return this.chess.isCheckmate();
  }

  isStalemate(): boolean {
    return this.chess.isStalemate();
  }

  isInsufficientMaterial(): boolean {
    return this.chess.isInsufficientMaterial();
  }

  isThreefoldRepetition(): boolean {
    return this.chess.isThreefoldRepetition();
  }

  isFiftyMoveDraw(): boolean {
    return this.chess.isDrawByFiftyMoves();
  }

  pieceAt(square: Square): Piece | undefined {
    const piece = this.chess.get(square as Parameters<Chess['get']>[0]);
    return piece ? { color: piece.color, type: piece.type } : undefined;
  }

  pieces(): PlacedPiece[] {
    const placed: PlacedPiece[] = [];
    for (const row of this.chess.board()) {
      for (const cell of row) {
        if (cell) placed.push({ square: cell.square, color: cell.color, type: cell.type });
      }
    }
    return placed;
  }

  kingSquare(color: Color): Square | undefined {
    return this.pieces().find((p) => p.type === 'k' && p.color === color)?.square;
  }

  /** Legal destinations for the piece on `from`, one entry per square. */
  legalTargets(from: Square): LegalTarget[] {
    const moves = this.chess.moves({
      square: from as Parameters<Chess['get']>[0],
      verbose: true,
    });
    const byTarget = new Map<Square, LegalTarget>();
    for (const move of moves) {
      byTarget.set(move.to, {
        to: move.to,
        isCapture: move.isCapture() || move.isEnPassant(),
        isPromotion: move.isPromotion(),
      });
    }
    return [...byTarget.values()];
  }

  legalMoves(): UciMove[] {
    return this.chess.moves({ verbose: true }).map((m) => m.lan);
  }

  isLegal(uci: UciMove): boolean {
    return this.legalMoves().includes(uci);
  }

  /** True when moving from → to is a legal pawn promotion (needs a piece choice). */
  isPromotion(from: Square, to: Square): boolean {
    return this.legalTargets(from).some((t) => t.to === to && t.isPromotion);
  }

  /** Applies a move if legal; returns its record, or null if illegal. */
  apply(uci: UciMove): MoveRecord | null {
    const parsed = parseUci(uci);
    if (!parsed || !this.isLegal(uci)) return null;
    const move = this.chess.move(parsed);
    const record = toRecord(move, this.chess);
    this.records.push(record);
    return record;
  }

  /** Takes back the last move; returns its record, or null at the start. */
  undo(): MoveRecord | null {
    if (this.records.length === 0) return null;
    this.chess.undo();
    return this.records.pop() ?? null;
  }
}
