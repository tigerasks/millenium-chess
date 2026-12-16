import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FALLBACK_ROSTER,
  PIECE_TYPES,
  parseRoster,
  resolveDuellists,
} from '../../../src/core/duellists';
import { seededRandom } from '../../../src/core/random';

const ROSTER_FILE = resolve(__dirname, '../../../public/duellists/roster.json');
const shipped = (): unknown => JSON.parse(readFileSync(ROSTER_FILE, 'utf8')) as unknown;

describe('shipped roster', () => {
  const { duellists, skipped } = parseRoster(shipped());

  it('has 18 valid duellists in popularity order', () => {
    expect(skipped).toBe(0);
    expect(duellists).toHaveLength(18);
    expect(duellists.map((d) => d.id).slice(0, 4)).toEqual([
      'yami-yugi',
      'kaiba',
      'jonouchi',
      'marik',
    ]);
    expect(duellists.at(-1)?.id).toBe('espa-roba');
  });

  it('has unique ids and popularity values', () => {
    expect(new Set(duellists.map((d) => d.id)).size).toBe(18);
    expect(new Set(duellists.map((d) => d.popularity)).size).toBe(18);
  });

  it('gives every duellist six named pieces with art files', () => {
    for (const duellist of duellists) {
      expect(duellist.avatar, duellist.id).toBe(`${duellist.id}/avatar.jpg`);
      for (const type of PIECE_TYPES) {
        const piece = duellist.pieces[type];
        expect(piece.name, `${duellist.id} ${type}`).not.toBe('');
        expect(piece.file).toBe(`${duellist.id}/${type}.jpg`);
      }
      expect(duellist.pieces.k.name).toBe(duellist.name);
    }
  });

  it('gives every duellist both game-over portraits (FR-20)', () => {
    for (const duellist of duellists) {
      expect(duellist.moods, duellist.id).toEqual({
        happy: `${duellist.id}/happy.png`,
        upset: `${duellist.id}/upset.png`,
      });
      for (const file of Object.values(duellist.moods ?? {})) {
        expect(existsSync(resolve(ROSTER_FILE, '..', file)), file).toBe(true);
      }
    }
  });

  it('keeps the default match intact', () => {
    const marik = duellists.find((d) => d.id === 'marik');
    expect(marik?.pieces.q.name).toBe('The Winged Dragon of Ra');
    expect(marik?.pieces.p.name).toBe('Ghoul');
    expect(duellists[0]?.pieces.p.name).toBe('Kuriboh');
  });
});

describe('parseRoster', () => {
  const piece = (name: string) => ({ name, file: null });
  const entry = (id: string, popularity: number) => ({
    id,
    name: id,
    popularity,
    avatar: null,
    pieces: Object.fromEntries(PIECE_TYPES.map((t) => [t, piece(t)])),
  });

  it('sorts by popularity and skips malformed or repeated entries', () => {
    const parsed = parseRoster({
      duellists: [
        entry('b', 2),
        entry('a', 1),
        entry('a', 3),
        { id: 'Bad Id', name: 'x', popularity: 4, pieces: {} },
        entry('random', 5),
      ],
    });
    expect(parsed.duellists.map((d) => d.id)).toEqual(['a', 'b']);
    expect(parsed.skipped).toBe(3);
  });

  it('rejects unsafe file paths', () => {
    const bad = entry('c', 1);
    bad.pieces['q'] = { name: 'q', file: '../escape.png' } as never;
    const parsed = parseRoster({ duellists: [bad, entry('d', 2)] });
    expect(parsed.duellists[0]?.pieces.q.file).toBeNull();
  });

  it('keeps both mood portraits or neither', () => {
    const withMoods = { ...entry('e', 1), moods: { happy: 'e/happy.png', upset: 'e/upset.png' } };
    const halfMoods = { ...entry('f', 2), moods: { happy: 'f/happy.png' } };
    const unsafe = { ...entry('g', 3), moods: { happy: '../x.png', upset: 'g/upset.png' } };
    const parsed = parseRoster({ duellists: [withMoods, halfMoods, unsafe] });
    expect(parsed.duellists.map((d) => d.moods)).toEqual([
      { happy: 'e/happy.png', upset: 'e/upset.png' },
      null,
      null,
    ]);
  });

  it('falls back to the default match when the data is unusable', () => {
    expect(parseRoster(null).duellists).toEqual(FALLBACK_ROSTER);
    expect(parseRoster({ duellists: [entry('solo', 1)] }).duellists).toEqual(FALLBACK_ROSTER);
  });
});

describe('resolveDuellists', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('keeps explicit choices, including mirror matches', () => {
    expect(resolveDuellists('a', 'c', ids, seededRandom(1))).toEqual(['a', 'c']);
    expect(resolveDuellists('b', 'b', ids, seededRandom(1))).toEqual(['b', 'b']);
  });

  it("never lets Random pick the other side's duellist", () => {
    for (let seed = 1; seed <= 200; seed++) {
      expect(resolveDuellists('random', 'c', ids, seededRandom(seed))[0]).not.toBe('c');
      expect(resolveDuellists('c', 'random', ids, seededRandom(seed))[1]).not.toBe('c');
      const [x, y] = resolveDuellists('random', 'random', ids, seededRandom(seed));
      expect(x).not.toBe(y);
    }
  });

  it('reaches every duellist and is deterministic per seed', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      seen.add(resolveDuellists('random', 'a', ids, seededRandom(seed))[0]);
    }
    expect([...seen].sort()).toEqual(['b', 'c', 'd']);
    expect(resolveDuellists('random', 'random', ids, seededRandom(9))).toEqual(
      resolveDuellists('random', 'random', ids, seededRandom(9)),
    );
  });

  it('treats unknown ids as Random', () => {
    expect(ids).toContain(resolveDuellists('ghost', 'a', ids, seededRandom(3))[0]);
  });
});
