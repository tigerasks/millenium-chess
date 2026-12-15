import type { DuellistChoice, DuellistId } from './duellists';

export type Color = 'w' | 'b';
export type PieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';
export type Mode = 'computer' | 'local';
export type Orientation = 'pass-and-play' | 'face-to-face';
export type RankId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type ColourChoice = 'w' | 'b' | 'random';
/** Long algebraic move, e.g. "e2e4" or "e7e8q". */
export type UciMove = string;
/** Board square, e.g. "e4". */
export type Square = string;

export interface TimeControl {
  baseMinutes: number;
  incrementSeconds: number;
}

/** A timed control, or no clock at all (FR-39). */
export type ClockSetting = TimeControl | 'unlimited';

export interface ClockSnapshot {
  wMs: number;
  bMs: number;
}

export type EndReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'fifty-move'
  | 'insufficient'
  | 'timeout'
  | 'timeout-vs-insufficient'
  | 'resignation'
  | 'agreement';

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export interface Outcome {
  result: GameResult;
  reason: EndReason;
  winner?: Color;
}

export interface GameConfig {
  mode: Mode;
  timeControl: ClockSetting;
  /** The duellist each colour plays as, with any Random choice already drawn (FR-37). */
  duellists: Record<Color, DuellistId>;
  /** The choices behind them, so a Rematch can draw Random again. */
  duellistChoices: Record<Color, DuellistChoice>;
  computer?: { rank: RankId; humanColor: Color; colourChoice: ColourChoice };
  local?: { orientation: Orientation };
}

export interface Piece {
  color: Color;
  type: PieceType;
}

export function opposite(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}
