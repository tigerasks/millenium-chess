import type { Mood } from '../../core/duellists';
import { COLOR_NAMES, PIECE_TYPE_NAMES, ROSTER } from '../../core/roster';
import type { Color, Piece, PieceType, Square } from '../../core/types';

/** Filled chess glyphs followed by U+FE0E so they render as text, not emoji. */
const GLYPHS: Readonly<Record<PieceType, string>> = {
  k: '♚︎',
  q: '♛︎',
  r: '♜︎',
  b: '♝︎',
  n: '♞︎',
  p: '♟︎',
};

export function glyph(type: PieceType): string {
  return GLYPHS[type];
}

/** Supplies art URLs and character names for pieces; url() is null when a piece has no art. */
export interface ArtSource {
  url(color: Color, type: PieceType): string | null;
  /** e.g. "Slifer the Sky Dragon"; empty when the piece has no character name. */
  name(color: Color, type: PieceType): string;
  /** Called when an image fails to load, so later tokens use the placeholder. */
  markBroken(color: Color, type: PieceType): void;
  /** FR-20: the duellist's game-over portrait, or null to show the king token. */
  portrait?(color: Color, mood: Mood): string | null;
  /** The duellist's name, e.g. "Kaiba". */
  duellistName?(color: Color): string;
}

export const NO_ART: ArtSource = {
  url: () => null,
  name: (color, type) => ROSTER[color][type],
  markBroken: () => {},
};

/** e.g. "White queen, Slifer the Sky Dragon, on d1". */
export function pieceLabel(piece: Piece, square?: Square, art: ArtSource = NO_ART): string {
  const character = art.name(piece.color, piece.type);
  const kind = `${COLOR_NAMES[piece.color]} ${PIECE_TYPE_NAMES[piece.type]}`;
  const base = character ? `${kind}, ${character}` : kind;
  return square ? `${base}, on ${square}` : base;
}

function renderPlaceholder(disc: HTMLElement, token: HTMLElement, type: PieceType): void {
  token.classList.add('token--placeholder');
  const glyphEl = document.createElement('span');
  glyphEl.className = 'token__glyph';
  glyphEl.setAttribute('aria-hidden', 'true');
  glyphEl.textContent = glyph(type);
  disc.replaceChildren(glyphEl);
  token.querySelector('.token__badge')?.remove();
}

/** Builds a medallion token (FR-11). The returned element has class `token`. */
export function createToken(piece: Piece, art: ArtSource = NO_ART): HTMLElement {
  const token = document.createElement('div');
  token.className = `token token--${piece.color}`;
  token.dataset['piece'] = `${piece.color}${piece.type}`;
  token.setAttribute('role', 'img');
  token.setAttribute('aria-label', pieceLabel(piece, undefined, art));

  const body = document.createElement('div');
  body.className = 'token__body';
  const disc = document.createElement('div');
  disc.className = 'token__disc';
  body.append(disc);
  token.append(body);

  const url = art.url(piece.color, piece.type);
  if (!url) {
    renderPlaceholder(disc, token, piece.type);
    return token;
  }

  const img = document.createElement('img');
  img.className = 'token__art';
  img.alt = '';
  img.draggable = false;
  img.src = url;
  img.addEventListener(
    'error',
    () => {
      art.markBroken(piece.color, piece.type);
      renderPlaceholder(disc, token, piece.type);
    },
    { once: true },
  );
  disc.append(img);

  const badge = document.createElement('span');
  badge.className = 'token__badge';
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = glyph(piece.type);
  body.append(badge);
  return token;
}
