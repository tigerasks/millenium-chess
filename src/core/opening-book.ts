import { Chess } from 'chess.js';
import { epdOf, familyOf, type BookJson, type BookPositionJson } from './openings';
import type { UciMove } from './types';

/** Notes as authored in data/openings/notes/ (02 §9a). */
export interface OpeningNotes {
  /** Family name → note. */
  families: Record<string, string>;
  /** Canonical SAN path of a move (e.g. "1. e4 c5 2. Nf3") → note. */
  moves: Record<string, string>;
}

/** One book move, as listed in the worklist for writing notes. */
export interface BookEdge {
  /** Shortest SAN path to the move; transpositions share it. */
  path: string;
  family: string;
  san: string;
  uci: UciMove;
  fenBefore: string;
  fenAfter: string;
  /** Named lines passing through the move, in file order. */
  lines: string[];
}

export interface CompileReport {
  lines: number;
  positions: number;
  moves: number;
  movesWithNotes: number;
  families: number;
  familiesWithNotes: number;
  /** Note keys that match no book move or family (typos, stale keys). */
  unknownMoveKeys: string[];
  unknownFamilyKeys: string[];
}

export interface CompiledBook {
  book: BookJson;
  report: CompileReport;
  edges: BookEdge[];
  /** Every family in the dataset, in file order, including those owning no moves. */
  families: string[];
}

/** "Sicilian Defense" → "sicilian-defense": the notes file name of a family. */
export function familySlug(family: string): string {
  return family
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

interface ParsedLine {
  eco: string;
  name: string;
  sans: string[];
}

/** Parses the Lichess TSV files (columns eco, name, pgn). */
export function parseLines(tsvFiles: readonly string[]): ParsedLine[] {
  const lines: ParsedLine[] = [];
  for (const file of tsvFiles) {
    for (const row of file.trim().split('\n').slice(1)) {
      const [eco, name, pgn] = row.split('\t');
      if (!eco || !name || !pgn) throw new Error(`Malformed opening row: ${row}`);
      const sans = pgn
        .replace(/\d+\.(\.\.)?/g, ' ')
        .trim()
        .split(/\s+/);
      lines.push({ eco, name, sans });
    }
  }
  return lines;
}

interface EdgeBuild extends BookEdge {
  depth: number;
  epdBefore: string;
  lineCount: number;
}

function pathLabel(index: number, san: string): string {
  return index % 2 === 0 ? `${index / 2 + 1}. ${san}` : san;
}

/** Compiles the dataset and notes into book.json plus a coverage report (02 §9a). */
export function compileBook(tsvFiles: readonly string[], notes: OpeningNotes): CompiledBook {
  const lines = parseLines(tsvFiles);
  const names: [string, string][] = [];
  const named = new Map<string, number>();
  const edges = new Map<string, EdgeBuild>();
  const positionMoves = new Map<string, string[]>();
  const positions = new Set<string>();

  lines.forEach((line) => {
    const chess = new Chess();
    const path: string[] = [];
    line.sans.forEach((san, i) => {
      const fenBefore = chess.fen();
      const epdBefore = epdOf(fenBefore);
      const move = chess.move(san);
      path.push(pathLabel(i, move.san));
      const key = `${epdBefore} ${move.lan}`;
      const existing = edges.get(key);
      if (!existing) {
        edges.set(key, {
          path: path.join(' '),
          family: familyOf(line.name),
          san: move.san,
          uci: move.lan,
          fenBefore,
          fenAfter: chess.fen(),
          lines: [line.name],
          depth: i + 1,
          epdBefore,
          lineCount: 1,
        });
        positionMoves.set(epdBefore, [...(positionMoves.get(epdBefore) ?? []), key]);
      } else {
        if (!existing.lines.includes(line.name)) existing.lines.push(line.name);
        existing.lineCount++;
        if (i + 1 < existing.depth) {
          existing.depth = i + 1;
          existing.path = path.join(' ');
          existing.family = familyOf(line.name);
        }
      }
      positions.add(epdOf(chess.fen()));
    });
    const end = epdOf(chess.fen());
    if (!named.has(end)) {
      named.set(end, names.length);
      names.push([line.eco, line.name]);
    }
  });

  const noteIndex = new Map<string, number>();
  const noteTexts: string[] = [];
  const indexOf = (text: string): number => {
    let index = noteIndex.get(text);
    if (index === undefined) {
      index = noteTexts.length;
      noteTexts.push(text);
      noteIndex.set(text, index);
    }
    return index;
  };

  const knownPaths = new Set<string>();
  let movesWithNotes = 0;
  const bookPositions: Record<string, BookPositionJson> = {};
  const start = epdOf(new Chess().fen());
  for (const epd of [start, ...positions]) {
    if (bookPositions[epd]) continue;
    const entry: BookPositionJson = { m: [] };
    const nameIndex = named.get(epd);
    if (nameIndex !== undefined) entry.n = nameIndex;
    for (const key of positionMoves.get(epd) ?? []) {
      const edge = edges.get(key) as EdgeBuild;
      knownPaths.add(edge.path);
      const text = notes.moves[edge.path];
      if (text) movesWithNotes++;
      entry.m.push([edge.uci, edge.san, text ? indexOf(text) : -1, edge.lineCount]);
    }
    bookPositions[epd] = entry;
  }

  const families = new Set(lines.map((l) => familyOf(l.name)));
  const familyNotes: Record<string, string> = {};
  for (const family of families) {
    const text = notes.families[family];
    if (text) familyNotes[family] = text;
  }

  const report: CompileReport = {
    lines: lines.length,
    positions: positions.size,
    moves: edges.size,
    movesWithNotes,
    families: families.size,
    familiesWithNotes: Object.keys(familyNotes).length,
    unknownMoveKeys: Object.keys(notes.moves).filter((k) => !knownPaths.has(k)),
    unknownFamilyKeys: Object.keys(notes.families).filter((k) => !families.has(k)),
  };

  const bookEdges: BookEdge[] = [...edges.values()].map(
    ({ path, family, san, uci, fenBefore, fenAfter, lines: through }) => ({
      path,
      family,
      san,
      uci,
      fenBefore,
      fenAfter,
      lines: through,
    }),
  );

  return {
    book: { version: 1, names, families: familyNotes, notes: noteTexts, positions: bookPositions },
    report,
    edges: bookEdges,
    families: [...families],
  };
}
