import type { RankId } from './types';

/** Engine settings for a rank. See docs/02-technical-design.md §7.2. */
export type EngineSettings =
  | {
      method: 'weakened';
      depth: number;
      multiPv: number;
      randomMoveChance: number;
      pickFromTop: number;
    }
  | { method: 'limited'; elo: number; fallbackDepth: number }
  | { method: 'full' };

export interface Rank {
  id: RankId;
  name: string;
  rating: number;
  moveTimeCapMs: number;
  engine: EngineSettings;
}

export const RANKS: readonly Rank[] = [
  {
    id: 1,
    name: 'Hobbyist',
    rating: 100,
    moveTimeCapMs: 1000,
    engine: { method: 'weakened', depth: 1, multiPv: 8, randomMoveChance: 0.45, pickFromTop: 8 },
  },
  {
    id: 2,
    name: 'Ghoul',
    rating: 400,
    moveTimeCapMs: 1000,
    engine: { method: 'weakened', depth: 2, multiPv: 6, randomMoveChance: 0.25, pickFromTop: 6 },
  },
  {
    id: 3,
    name: 'Rare Hunter',
    rating: 600,
    moveTimeCapMs: 1000,
    engine: { method: 'weakened', depth: 3, multiPv: 5, randomMoveChance: 0.12, pickFromTop: 4 },
  },
  {
    id: 4,
    name: 'Duelist',
    rating: 900,
    moveTimeCapMs: 1000,
    engine: { method: 'weakened', depth: 5, multiPv: 4, randomMoveChance: 0.06, pickFromTop: 3 },
  },
  {
    id: 5,
    name: 'Finalist',
    rating: 1200,
    moveTimeCapMs: 1000,
    engine: { method: 'weakened', depth: 8, multiPv: 3, randomMoveChance: 0.02, pickFromTop: 2 },
  },
  {
    id: 6,
    name: 'Tomb Keeper',
    rating: 1600,
    moveTimeCapMs: 800,
    engine: { method: 'limited', elo: 1600, fallbackDepth: 10 },
  },
  {
    id: 7,
    name: 'Millennium Bearer',
    rating: 2000,
    moveTimeCapMs: 1000,
    engine: { method: 'limited', elo: 2000, fallbackDepth: 12 },
  },
  {
    id: 8,
    name: 'High Priest',
    rating: 2400,
    moveTimeCapMs: 1200,
    engine: { method: 'limited', elo: 2400, fallbackDepth: 14 },
  },
  {
    id: 9,
    name: 'King of Games',
    rating: 2800,
    moveTimeCapMs: 1500,
    engine: { method: 'limited', elo: 2800, fallbackDepth: 16 },
  },
  { id: 10, name: 'Pharaoh', rating: 3200, moveTimeCapMs: 2000, engine: { method: 'full' } },
];

export const DEFAULT_RANK: RankId = 4;

/** Ranks using the weakened method wait at least this long before showing a move (§7.3). */
export const HUMAN_FEEL_DELAY_MS = { min: 400, max: 1200 } as const;

export function getRank(id: RankId): Rank {
  const rank = RANKS.find((r) => r.id === id);
  if (!rank) throw new Error(`Unknown rank ${id}`);
  return rank;
}

export function isRankId(value: unknown): value is RankId {
  return typeof value === 'number' && RANKS.some((r) => r.id === value);
}

/** Think-time budget: min(cap, max(100, myClock / 30 + 0.8 × increment)). */
export function moveBudgetMs(rank: Rank, myClockMs: number, incrementMs: number): number {
  return Math.round(
    Math.min(rank.moveTimeCapMs, Math.max(100, myClockMs / 30 + 0.8 * incrementMs)),
  );
}
