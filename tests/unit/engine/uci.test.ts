import { describe, expect, it } from 'vitest';
import {
  InfoCollector,
  parseBestMove,
  parseInfo,
  parseOptionName,
  scoreValue,
} from '../../../src/engine/uci';

const FIXTURE = [
  'info depth 1 seldepth 2 multipv 1 score cp -6 nodes 57 nps 7125 hashfull 0 time 8 pv e7e5',
  'info depth 1 seldepth 2 multipv 2 score cp -26 nodes 57 nps 7125 hashfull 0 time 8 pv e7e6',
  'info depth 5 seldepth 9 multipv 1 score cp -13 nodes 4372 nps 208190 time 21 pv e7e5 g1f3 b8c6',
  'info depth 5 seldepth 6 multipv 2 score cp -23 nodes 4372 nps 208190 time 21 pv c7c5 b1c3',
  'info depth 5 seldepth 11 multipv 3 score cp -25 nodes 4372 nps 208190 time 21 pv e7e6 g1f3',
  'bestmove e7e5 ponder g1f3',
];

describe('parseInfo', () => {
  it('parses depth, multipv, score and first pv move', () => {
    expect(parseInfo(FIXTURE[2] ?? '')).toEqual({
      depth: 5,
      multipv: 1,
      score: { type: 'cp', value: -13 },
      move: 'e7e5',
    });
  });

  it('defaults multipv to 1', () => {
    expect(parseInfo('info depth 3 score cp 20 pv d2d4')?.multipv).toBe(1);
  });

  it('parses mate scores and bounds', () => {
    expect(parseInfo('info depth 9 multipv 2 score mate -3 nodes 10 pv h7h6')?.score).toEqual({
      type: 'mate',
      value: -3,
    });
    expect(parseInfo('info depth 9 score cp 31 lowerbound nodes 9 pv e2e4')?.score.value).toBe(31);
  });

  it('ignores lines without a pv or score', () => {
    expect(parseInfo('info string NNUE evaluation enabled')).toBeNull();
    expect(parseInfo('info depth 4 currmove e2e4 currmovenumber 1')).toBeNull();
    expect(parseInfo('bestmove e2e4')).toBeNull();
  });
});

describe('parseBestMove', () => {
  it('extracts the move', () => {
    expect(parseBestMove('bestmove e7e5 ponder g1f3')).toBe('e7e5');
    expect(parseBestMove('bestmove a7a8q')).toBe('a7a8q');
  });

  it('handles (none) and other lines', () => {
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('readyok')).toBeUndefined();
  });
});

describe('parseOptionName', () => {
  it('reads advertised option names', () => {
    expect(parseOptionName('option name UCI_Elo type spin default 1320 min 1320 max 3190')).toBe(
      'UCI_Elo',
    );
    expect(parseOptionName('option name Clear Hash type button')).toBe('Clear Hash');
    expect(parseOptionName('uciok')).toBeNull();
  });
});

describe('scores', () => {
  it('ranks mates above centipawns', () => {
    expect(scoreValue({ type: 'mate', value: 2 })).toBe(99_998);
    expect(scoreValue({ type: 'mate', value: -2 })).toBe(-99_998);
    expect(scoreValue({ type: 'mate', value: 1 })).toBeGreaterThan(
      scoreValue({ type: 'mate', value: 3 }),
    );
    expect(scoreValue({ type: 'mate', value: -1 })).toBeLessThan(
      scoreValue({ type: 'mate', value: -3 }),
    );
  });
});

describe('InfoCollector', () => {
  it('keeps the deepest line per multipv, best first', () => {
    const collector = new InfoCollector();
    for (const line of FIXTURE) {
      const info = parseInfo(line);
      if (info) collector.add(info);
    }
    expect(collector.ranked().map((l) => [l.move, l.depth])).toEqual([
      ['e7e5', 5],
      ['c7c5', 5],
      ['e7e6', 5],
    ]);
  });
});
