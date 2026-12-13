import type { Color, PieceType } from './types';

/** On-screen side names (01 §5.1). */
export const SIDE_NAMES: Readonly<Record<Color, string>> = { w: 'Yugi', b: 'Marik' };

export const COLOR_NAMES: Readonly<Record<Color, string>> = { w: 'White', b: 'Black' };

export const PIECE_TYPE_NAMES: Readonly<Record<PieceType, string>> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

/** Character names per piece (01 §5.1). */
export const ROSTER: Readonly<Record<Color, Readonly<Record<PieceType, string>>>> = {
  w: {
    k: 'Yami Yugi',
    q: 'Slifer the Sky Dragon',
    r: 'Dark Magician',
    b: 'Dark Magician Girl',
    n: 'Gaia the Fierce Knight',
    p: 'Kuriboh',
  },
  b: {
    k: 'Marik',
    q: 'The Winged Dragon of Ra',
    r: 'Lava Golem',
    b: 'Helpoemer',
    n: 'Viser Des',
    p: 'Ghoul',
  },
};

/** Manifest key for a piece, e.g. "wQ". */
export function pieceKey(color: Color, type: PieceType): string {
  return `${color}${type.toUpperCase()}`;
}
