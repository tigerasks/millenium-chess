import { describe, expect, it } from 'vitest';
import { DEFAULT_MATCH } from '../helpers/match';
import { buildPgn, movetext, pgnFilename, playerName } from '../../../src/core/pgn';
import type { GameConfig } from '../../../src/core/types';

const LOCAL: GameConfig = {
  mode: 'local',
  ...DEFAULT_MATCH,
  timeControl: { baseMinutes: 10, incrementSeconds: 0 },
  local: { orientation: 'pass-and-play' },
};

const COMPUTER: GameConfig = {
  mode: 'computer',
  ...DEFAULT_MATCH,
  timeControl: { baseMinutes: 3, incrementSeconds: 2 },
  computer: { rank: 4, humanColor: 'b', colourChoice: 'random' },
};

const DATE = new Date(2026, 11, 13, 9, 5);
const SITE = 'https://example.github.io/millenium-chess/';

describe('buildPgn', () => {
  it("exports Fool's Mate exactly", () => {
    const pgn = buildPgn({
      config: LOCAL,
      sans: ['f3', 'e5', 'g4', 'Qh4#'],
      outcome: { result: '0-1', reason: 'checkmate', winner: 'b' },
      site: SITE,
      date: DATE,
    });
    expect(pgn).toBe(
      [
        '[Event "Millennium Chess"]',
        `[Site "${SITE}"]`,
        '[Date "2026.12.13"]',
        '[Round "-"]',
        '[White "Yugi"]',
        '[Black "Marik"]',
        '[Result "0-1"]',
        '[TimeControl "600+0"]',
        '[Termination "normal"]',
        '',
        '1. f3 e5 2. g4 Qh4# 0-1',
        '',
      ].join('\n'),
    );
  });

  it('names the computer and the player on the right sides', () => {
    const pgn = buildPgn({ config: COMPUTER, sans: [], site: SITE, date: DATE });
    expect(pgn).toContain('[White "Computer (Duelist 900)"]');
    expect(pgn).toContain('[Black "Player"]');
    expect(pgn).toContain('[TimeControl "180+2"]');
  });

  it('marks games in progress as unterminated', () => {
    const pgn = buildPgn({ config: LOCAL, sans: ['e4'], site: SITE, date: DATE });
    expect(pgn).toContain('[Result "*"]');
    expect(pgn).toContain('[Termination "unterminated"]');
    expect(pgn.endsWith('1. e4 *\n')).toBe(true);
  });

  it('marks timeouts as time forfeits', () => {
    for (const outcome of [
      { result: '1-0', reason: 'timeout', winner: 'w' } as const,
      { result: '1/2-1/2', reason: 'timeout-vs-insufficient' } as const,
    ]) {
      const pgn = buildPgn({ config: LOCAL, sans: ['e4'], outcome, site: SITE, date: DATE });
      expect(pgn).toContain('[Termination "time forfeit"]');
      expect(pgn).toContain(`[Result "${outcome.result}"]`);
    }
  });

  it('escapes quotes in tag values', () => {
    const pgn = buildPgn({ config: LOCAL, sans: [], site: 'https://x/"a"', date: DATE });
    expect(pgn).toContain('[Site "https://x/\\"a\\""]');
  });
});

describe('movetext', () => {
  it('wraps long games at 80 characters', () => {
    const sans = Array.from({ length: 60 }, (_, i) => (i % 2 === 0 ? 'Nf3' : 'Nf6'));
    const text = movetext(sans, '*');
    for (const line of text.split('\n')) expect(line.length).toBeLessThanOrEqual(80);
    expect(text.replace(/\n/g, ' ')).toMatch(/^1\. Nf3 Nf6 2\. Nf3 .* 30\. Nf3 Nf6 \*$/);
  });

  it('is just the result for an empty game', () => {
    expect(movetext([], '*')).toBe('*');
  });
});

describe('helpers', () => {
  it('builds the export filename in local time', () => {
    expect(pgnFilename(DATE)).toBe('millennium-chess-20261213-0905.pgn');
  });

  it('names local players by side', () => {
    expect(playerName(LOCAL, 'w')).toBe('Yugi');
    expect(playerName(LOCAL, 'b')).toBe('Marik');
  });
});

describe('duellist names', () => {
  it('names local players after their duellists', () => {
    const pgn = buildPgn({
      config: LOCAL,
      sans: [],
      site: SITE,
      date: DATE,
      names: { w: 'Kaiba', b: 'Mai' },
    });
    expect(pgn).toContain('[White "Kaiba"]');
    expect(pgn).toContain('[Black "Mai"]');
  });
});

describe('opening tags', () => {
  it('adds ECO and Opening after Termination', () => {
    const pgn = buildPgn({
      config: LOCAL,
      sans: ['e4', 'c5'],
      site: SITE,
      date: DATE,
      opening: { eco: 'B20', name: 'Sicilian Defense' },
    });
    expect(pgn).toContain(
      '[Termination "unterminated"]\n[ECO "B20"]\n[Opening "Sicilian Defense"]\n',
    );
  });

  it('omits them without an opening', () => {
    const pgn = buildPgn({ config: LOCAL, sans: [], site: SITE, date: DATE, opening: null });
    expect(pgn).not.toContain('[ECO');
    expect(pgn).not.toContain('[Opening');
  });
});
