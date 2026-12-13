import { describe, expect, it } from 'vitest';
import { SoundPlayer, soundForMove, type SoundEvent } from '../../../src/audio/sounds';
import type { MoveRecord } from '../../../src/core/game';

interface Recorded {
  tones: number[];
  clicks: number;
}

/** Minimal AudioContext stand-in that records which sounds were built. */
function mockContext(): { ctx: AudioContext; recorded: Recorded } {
  const recorded: Recorded = { tones: [], clicks: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  });
  const node = <T extends object>(extra: T) => {
    const n = {
      ...extra,
      connect: (target: unknown) => target,
    };
    return n;
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 48_000,
    state: 'running',
    destination: node({}),
    resume: () => Promise.resolve(),
    createBuffer: (_channels: number, length: number) => ({
      getChannelData: () => new Float32Array(length),
    }),
    createBufferSource: () => {
      recorded.clicks++;
      return node({ buffer: null, start: () => undefined, stop: () => undefined });
    },
    createBiquadFilter: () => node({ type: '', frequency: param(), Q: param() }),
    createGain: () => node({ gain: param() }),
    createOscillator: () =>
      node({
        type: '',
        frequency: {
          ...param(),
          setValueAtTime: (value: number) => {
            recorded.tones.push(value);
          },
        },
        start: () => undefined,
        stop: () => undefined,
      }),
  };
  return { ctx: ctx as unknown as AudioContext, recorded };
}

function playOnce(event: SoundEvent): Recorded {
  const { ctx, recorded } = mockContext();
  new SoundPlayer(false, () => ctx).play(event);
  return recorded;
}

function move(overrides: Partial<MoveRecord>): MoveRecord {
  return {
    uci: 'e2e4',
    san: 'e4',
    color: 'w',
    piece: 'p',
    from: 'e2',
    to: 'e4',
    isCapture: false,
    isCastle: false,
    isEnPassant: false,
    isCheck: false,
    isCheckmate: false,
    fenAfter: '',
    ...overrides,
  };
}

describe('SoundPlayer', () => {
  it.each<[SoundEvent, Recorded]>([
    ['move', { tones: [], clicks: 1 }],
    ['capture', { tones: [120], clicks: 1 }],
    ['castle', { tones: [], clicks: 2 }],
    ['check', { tones: [660, 880], clicks: 0 }],
    ['promotion', { tones: [523, 659, 784], clicks: 0 }],
    ['gameEnd', { tones: [110, 220, 330], clicks: 0 }],
    ['lowTime', { tones: [880, 880, 880], clicks: 0 }],
  ])('%s builds its sound', (event, expected) => {
    expect(playOnce(event)).toEqual(expected);
  });

  it('plays nothing while muted', () => {
    const { ctx, recorded } = mockContext();
    const player = new SoundPlayer(true, () => ctx);
    player.play('check');
    player.play('move');
    expect(recorded).toEqual({ tones: [], clicks: 0 });
    player.muted = false;
    player.play('move');
    expect(recorded.clicks).toBe(1);
  });

  it('creates a single context', () => {
    let created = 0;
    const { ctx } = mockContext();
    const player = new SoundPlayer(false, () => {
      created++;
      return ctx;
    });
    player.unlock();
    player.play('move');
    player.play('check');
    expect(created).toBe(1);
  });

  it('stays silent when audio is unavailable', () => {
    const player = new SoundPlayer(false, () => {
      throw new Error('no audio');
    });
    expect(() => player.play('move')).not.toThrow();
  });
});

describe('soundForMove', () => {
  it('maps moves to sounds', () => {
    expect(soundForMove(move({}))).toBe('move');
    expect(soundForMove(move({ isCapture: true }))).toBe('capture');
    expect(soundForMove(move({ isCastle: true }))).toBe('castle');
    expect(soundForMove(move({ promotion: 'q' }))).toBe('promotion');
    expect(soundForMove(move({ isCheck: true }))).toBe('check');
  });

  it('plays only the check sound for a capture with check', () => {
    expect(soundForMove(move({ isCapture: true, isCheck: true }))).toBe('check');
  });

  it('leaves checkmate to the game-end gong', () => {
    expect(soundForMove(move({ isCheck: true, isCheckmate: true }))).toBeNull();
  });
});
