import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Game } from '../../../src/core/game';
import { compileBook, familySlug, type CompiledBook } from '../../../src/core/opening-book';
import {
  describe as describeOpening,
  epdOf,
  lastNamedOpening,
  numberedSan,
  parseBook,
} from '../../../src/core/openings';

const DATA = resolve(__dirname, '../../../data/openings/lichess');
const TSV = ['a', 'b', 'c', 'd', 'e'].map((l) => readFileSync(`${DATA}/${l}.tsv`, 'utf8'));
const NAJDORF = ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'];

let compiled: CompiledBook;

beforeAll(() => {
  compiled = compileBook(TSV, {
    families: { 'Sicilian Defense': 'Black fights for d4 from the side.' },
    moves: { '1. e4': 'Takes the centre.', '1. e4 c5': 'Hits d4 from the flank.' },
  });
});

describe('compileBook', () => {
  it('covers the whole dataset', () => {
    expect(compiled.report).toMatchObject({
      lines: 3865,
      positions: 7982,
      moves: 8192,
      movesWithNotes: 2,
      families: 149,
      familiesWithNotes: 1,
      unknownMoveKeys: [],
      unknownFamilyKeys: [],
    });
  });

  it('reports note keys that match nothing', () => {
    const { report } = compileBook(TSV, {
      families: { 'Sicillian Defense': 'typo' },
      moves: { '1. e4 c4': 'not a book move' },
    });
    expect(report.unknownMoveKeys).toEqual(['1. e4 c4']);
    expect(report.unknownFamilyKeys).toEqual(['Sicillian Defense']);
  });

  it('lists every family, including those owning no moves', () => {
    expect(compiled.families).toHaveLength(149);
    expect(new Set(compiled.edges.map((e) => e.family)).size).toBeLessThan(149);
  });

  it('gives every move a unique canonical path', () => {
    const paths = compiled.edges.map((e) => e.path);
    expect(new Set(paths).size).toBe(8192);
    expect(paths).toContain('1. e4 c5 2. Nf3');
  });

  it('keys transposed move orders to one position', () => {
    const viaKnight = Game.fromMoves(['g1f3', 'd7d5', 'd2d4']);
    const viaPawn = Game.fromMoves(['d2d4', 'd7d5', 'g1f3']);
    expect(epdOf(viaKnight?.fen ?? '')).toBe(epdOf(viaPawn?.fen ?? ''));
    expect(compiled.book.positions[epdOf(viaKnight?.fen ?? '')]).toBeDefined();
  });

  it('makes slugs for note files', () => {
    expect(familySlug('Sicilian Defense')).toBe('sicilian-defense');
    expect(familySlug("Queen's Gambit Declined")).toBe('queen-s-gambit-declined');
    expect(familySlug('Réti Opening')).toBe('reti-opening');
  });
});

describe('describe', () => {
  it('lists the book moves at the start', () => {
    const state = describeOpening([], compiled.book);
    expect(state.kind).toBe('start');
    if (state.kind === 'start') expect(state.bookMoves).toHaveLength(20);
  });

  it('names the Najdorf', () => {
    const state = describeOpening(NAJDORF, compiled.book);
    expect(state.kind).toBe('book');
    if (state.kind !== 'book') return;
    expect(state.opening).toEqual({
      eco: 'B90',
      name: 'Sicilian Defense: Najdorf Variation',
      family: 'Sicilian Defense',
    });
    expect(state.lastMove).toBe('5…a6');
    expect(state.familyNote).toBe('Black fights for d4 from the side.');
    expect(state.bookMoves.length).toBeGreaterThan(0);
  });

  it('returns the note of the last move', () => {
    const state = describeOpening(['e2e4', 'c7c5'], compiled.book);
    expect(state.kind === 'book' && state.note).toBe('Hits d4 from the flank.');
  });

  it('orders book moves most common first', () => {
    const state = describeOpening(['e2e4'], compiled.book);
    if (state.kind !== 'book') throw new Error('expected book');
    const sans = state.bookMoves.map((m) => m.san);
    expect(sans.indexOf('c5')).toBeLessThan(sans.indexOf('a6'));
  });

  it('reports leaving the book', () => {
    const state = describeOpening(['e2e4', 'e7e5', 'e1e2', 'b8c6', 'e2e1'], compiled.book);
    expect(state.kind).toBe('out');
  });

  it('resumes after transposing back into the book', () => {
    // 2. Ng1 leaves the book; 2...Ng8 returns to the start position, which is in it.
    expect(describeOpening(['g1f3', 'g8f6', 'f3g1'], compiled.book).kind).toBe('out');
    const back = describeOpening(['g1f3', 'g8f6', 'f3g1', 'f6g8'], compiled.book);
    expect(back.kind).toBe('book');
    if (back.kind === 'book') expect(back.note).toBeNull();
  });

  it('labels moves with numbers', () => {
    expect(numberedSan(0, 'e4')).toBe('1. e4');
    expect(numberedSan(9, 'a6')).toBe('5…a6');
  });
});

describe('lastNamedOpening', () => {
  it('keeps the last name after leaving the book', () => {
    const moves = [...NAJDORF, 'h2h3', 'h7h6', 'a2a3', 'h6h5'];
    expect(lastNamedOpening(moves, compiled.book)?.eco).toBe('B90');
    expect(lastNamedOpening([], compiled.book)).toBeNull();
  });
});

describe('parseBook', () => {
  it('accepts a compiled book and rejects other data', () => {
    expect(parseBook(JSON.parse(JSON.stringify(compiled.book)))).not.toBeNull();
    expect(parseBook({ version: 2 })).toBeNull();
    expect(parseBook(null)).toBeNull();
  });
});
