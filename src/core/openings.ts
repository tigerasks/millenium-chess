import { Game } from './game';
import type { UciMove } from './types';

/**
 * Compiled opening book (02 §9a). Positions are keyed by EPD: placement, side to move, castling
 * rights and en passant square, so transpositions meet at the same key.
 */
export interface BookJson {
  version: 1;
  /** [eco, full name] per named line. */
  names: [string, string][];
  /** Family name → family note (FR-43). */
  families: Record<string, string>;
  /** De-duplicated move notes. */
  notes: string[];
  positions: Record<string, BookPositionJson>;
}

export interface BookPositionJson {
  /** Index into `names` when a named line ends here. */
  n?: number;
  /** Book moves from here: [uci, san, note index or -1, named lines through the move]. */
  m: [UciMove, string, number, number][];
}

export interface BookMove {
  uci: UciMove;
  san: string;
  note: string | null;
}

export interface OpeningName {
  eco: string;
  name: string;
  family: string;
}

export type OpeningState =
  | { kind: 'start'; bookMoves: BookMove[] }
  | {
      kind: 'book';
      opening: OpeningName | null;
      /** The note for the last move, or null when it has none yet (or arrived by transposition). */
      note: string | null;
      familyNote: string | null;
      /** SAN of the last move, with its move number, e.g. "5…a6". */
      lastMove: string;
      bookMoves: BookMove[];
    }
  | { kind: 'out'; leftWith: string; lastOpening: OpeningName | null };

/** The EPD key of a FEN: its first four fields. */
export function epdOf(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

/** The family is the part of a name before ":", e.g. "Sicilian Defense". */
export function familyOf(name: string): string {
  return name.split(':')[0]?.trim() ?? name;
}

/** "1. e4", "1…c5" style labels for ply `index` (0-based). */
export function numberedSan(index: number, san: string): string {
  const number = Math.floor(index / 2) + 1;
  return index % 2 === 0 ? `${number}. ${san}` : `${number}…${san}`;
}

function openingName(book: BookJson, index: number | undefined): OpeningName | null {
  if (index === undefined) return null;
  const entry = book.names[index];
  if (!entry) return null;
  return { eco: entry[0], name: entry[1], family: familyOf(entry[1]) };
}

function bookMovesAt(book: BookJson, epd: string): BookMove[] {
  const position = book.positions[epd];
  if (!position) return [];
  return [...position.m]
    .sort((a, b) => b[3] - a[3])
    .map(([uci, san, note]) => ({ uci, san, note: note >= 0 ? (book.notes[note] ?? null) : null }));
}

/**
 * Where a game stands against the book (FR-41, FR-42), walking its moves from the standard start
 * position. Games from other start positions are out of book.
 */
export function describe(moves: readonly UciMove[], book: BookJson): OpeningState {
  const game = new Game();
  if (moves.length === 0) return { kind: 'start', bookMoves: bookMovesAt(book, epdOf(game.fen)) };

  let lastNamed: number | undefined;
  let leftWith: string | null = null;
  let lastNote: string | null = null;
  let lastSan = '';
  for (let i = 0; i < moves.length; i++) {
    const uci = moves[i] as UciMove;
    const before = book.positions[epdOf(game.fen)];
    const entry = before?.m.find((m) => m[0] === uci);
    const record = game.apply(uci);
    if (!record) break;
    lastSan = numberedSan(i, record.san);
    const after = book.positions[epdOf(game.fen)];
    if (after) {
      // In book, possibly by transposing back after leaving it.
      leftWith = null;
      if (after.n !== undefined) lastNamed = after.n;
      lastNote = entry && entry[2] >= 0 ? (book.notes[entry[2]] ?? null) : null;
    } else if (leftWith === null) {
      leftWith = lastSan;
    }
  }

  const opening = openingName(book, lastNamed);
  if (leftWith !== null) return { kind: 'out', leftWith, lastOpening: opening };
  return {
    kind: 'book',
    opening,
    note: lastNote,
    familyNote: opening ? (book.families[opening.family] ?? null) : null,
    lastMove: lastSan,
    bookMoves: bookMovesAt(book, epdOf(game.fen)),
  };
}

/** The last named opening the game reached (for the PGN ECO/Opening tags, FR-29). */
export function lastNamedOpening(moves: readonly UciMove[], book: BookJson): OpeningName | null {
  const game = new Game();
  let lastNamed: number | undefined;
  for (const uci of moves) {
    if (!game.apply(uci)) break;
    const position = book.positions[epdOf(game.fen)];
    if (position?.n !== undefined) lastNamed = position.n;
  }
  return openingName(book, lastNamed);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Light shape check of a fetched book; null when it isn't one. */
export function parseBook(data: unknown): BookJson | null {
  if (!isRecord(data) || data['version'] !== 1) return null;
  if (!Array.isArray(data['names']) || !Array.isArray(data['notes'])) return null;
  if (!isRecord(data['positions']) || !isRecord(data['families'])) return null;
  return data as unknown as BookJson;
}
