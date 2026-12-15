import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileBook } from '../../../src/core/opening-book';

const ROOT = resolve(__dirname, '../../../data/openings');
const TSV = ['a', 'b', 'c', 'd', 'e'].map((l) => readFileSync(`${ROOT}/lichess/${l}.tsv`, 'utf8'));
const read = (file: string): Record<string, string> =>
  JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;

function shippedNotes() {
  const moves: Record<string, string> = {};
  for (const file of readdirSync(`${ROOT}/notes/moves`)) {
    for (const [key, text] of Object.entries(read(`${ROOT}/notes/moves/${file}`))) {
      expect(moves[key], `${key} appears in two files`).toBeUndefined();
      moves[key] = text;
    }
  }
  return { families: read(`${ROOT}/notes/families.json`), moves };
}

describe('shipped opening notes (FR-43)', () => {
  const notes = shippedNotes();
  const { report } = compileBook(TSV, notes);

  it('cover every book move and every family, with no stray keys', () => {
    expect(report.movesWithNotes).toBe(8192);
    expect(report.familiesWithNotes).toBe(149);
    expect(report.unknownMoveKeys).toEqual([]);
    expect(report.unknownFamilyKeys).toEqual([]);
  });

  it('follow the writing rules', () => {
    for (const [key, text] of Object.entries(notes.moves)) {
      const words = text.split(/\s+/).length;
      expect(words, key).toBeGreaterThanOrEqual(10);
      expect(words, key).toBeLessThanOrEqual(70);
      expect(text, key).not.toMatch(/\bbest\b|!|\?/i);
    }
  });

  it('never repeat one note for two moves', () => {
    const texts = Object.values(notes.moves);
    expect(new Set(texts).size).toBe(texts.length);
  });
});
