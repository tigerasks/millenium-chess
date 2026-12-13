import type { MoveRecord } from '../core/game';

export type SoundEvent =
  'move' | 'capture' | 'castle' | 'check' | 'promotion' | 'gameEnd' | 'lowTime';

/**
 * The sound for a move (FR-30). Checkmate plays nothing here: the game-end gong follows. A move
 * that both captures and checks plays the check sound only.
 */
export function soundForMove(move: MoveRecord): SoundEvent | null {
  if (move.isCheckmate) return null;
  if (move.isCheck) return 'check';
  if (move.promotion) return 'promotion';
  if (move.isCastle) return 'castle';
  if (move.isCapture) return 'capture';
  return 'move';
}

const CLICK_S = 0.04;

/** Synthesised sounds with the Web Audio API; no audio files (02 §10). */
export class SoundPlayer {
  private context: AudioContext | null = null;
  private noise: AudioBuffer | null = null;

  constructor(
    public muted: boolean,
    private readonly createContext: () => AudioContext = () => new AudioContext(),
  ) {}

  /** Creates and resumes the single AudioContext; call from a user gesture. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  play(event: SoundEvent): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    switch (event) {
      case 'move':
        this.click(ctx, t);
        break;
      case 'capture':
        this.click(ctx, t);
        this.tone(ctx, 120, t, 0.08, 0.35);
        break;
      case 'castle':
        this.click(ctx, t);
        this.click(ctx, t + 0.09);
        break;
      case 'check':
        this.tone(ctx, 660, t, 0.12);
        this.tone(ctx, 880, t + 0.12, 0.12);
        break;
      case 'promotion':
        [523, 659, 784].forEach((f, i) => this.tone(ctx, f, t + i * 0.09, 0.09));
        break;
      case 'gameEnd':
        [
          [110, 0.3],
          [220, 0.15],
          [330, 0.1],
        ].forEach(([f, g]) => this.gong(ctx, f ?? 110, t, g ?? 0.1));
        break;
      case 'lowTime':
        [0, 0.14, 0.28].forEach((offset) => this.tone(ctx, 880, t + offset, 0.07, 0.15));
        break;
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.context) return this.context;
    try {
      this.context = this.createContext();
    } catch {
      return null;
    }
    return this.context;
  }

  /** 40 ms band-passed noise click. */
  private click(ctx: AudioContext, at: number): void {
    if (!this.noise) {
      const length = Math.ceil(ctx.sampleRate * CLICK_S);
      this.noise = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.6, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + CLICK_S);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(at);
    source.stop(at + CLICK_S);
  }

  private tone(ctx: AudioContext, frequency: number, at: number, duration: number, level = 0.2) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, at);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(level, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + duration);
  }

  /** Sine partial with a 1.2 s exponential decay. */
  private gong(ctx: AudioContext, frequency: number, at: number, level: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, at);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 1.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 1.2);
  }
}
