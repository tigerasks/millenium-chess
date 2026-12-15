import type { LegalTarget, PlacedPiece } from '../../core/game';
import type { Square } from '../../core/types';
import { NO_ART, createToken, pieceLabel, type ArtSource } from './tokens';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export interface BoardRenderState {
  pieces: readonly PlacedPiece[];
  lastMove?: { from: Square; to: Square } | undefined;
  checkSquare?: Square | undefined;
  selected?: Square | undefined;
  targets: readonly LegalTarget[];
  /** True when Black is at the bottom (the board is rotated 180°). */
  turned: boolean;
  /** Every piece is drawn upside down, facing the far player (face-to-face on Black's turn). */
  piecesFlipped?: boolean;
}

/** Column (0 = a) and row (0 = rank 8) of a square in the unrotated board. */
export function squareToCell(square: Square): { col: number; row: number } {
  const col = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const row = 8 - Number(square[1]);
  return { col, row };
}

export function cellToSquare(col: number, row: number): Square | null {
  if (col < 0 || col > 7 || row < 0 || row > 7) return null;
  return `${FILES[col]}${8 - row}`;
}

function setTokenCell(token: HTMLElement, square: Square): void {
  const { col, row } = squareToCell(square);
  token.style.transform = `translate(${col * 100}%, ${row * 100}%)`;
}

/** Renders squares, coordinates, highlights and piece tokens. Holds no game logic. */
export class BoardView {
  readonly element: HTMLElement;
  private readonly squares = new Map<Square, HTMLElement>();
  private readonly piecesLayer: HTMLElement;
  private tokens = new Map<Square, HTMLElement>();
  private turned: boolean | null = null;

  constructor(private readonly art: ArtSource = NO_ART) {
    this.element = document.createElement('div');
    this.element.className = 'board';
    this.element.setAttribute('role', 'grid');
    this.element.setAttribute('aria-label', 'Chess board');

    const grid = document.createElement('div');
    grid.className = 'board__squares';
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const square = cellToSquare(col, row) as Square;
        const el = document.createElement('div');
        el.className = `board__square board__square--${(row + col) % 2 === 0 ? 'light' : 'dark'}`;
        el.dataset['square'] = square;
        el.setAttribute('role', 'gridcell');
        el.setAttribute('aria-label', square);
        grid.append(el);
        this.squares.set(square, el);
      }
    }
    this.piecesLayer = document.createElement('div');
    this.piecesLayer.className = 'board__pieces';
    this.element.append(grid, this.piecesLayer);
  }

  get isTurned(): boolean {
    return this.turned === true;
  }

  tokenAt(square: Square): HTMLElement | undefined {
    return this.tokens.get(square);
  }

  render(state: BoardRenderState): void {
    this.renderOrientation(state.turned);
    this.element.classList.toggle('board--pieces-flipped', state.piecesFlipped === true);
    this.renderSquares(state);
    this.renderPieces(state);
  }

  /** Puts a token back on its square (after a cancelled drag). */
  resetToken(square: Square): void {
    const token = this.tokens.get(square);
    if (token) setTokenCell(token, square);
  }

  private renderOrientation(turned: boolean): void {
    if (this.turned === turned) return;
    const first = this.turned === null;
    if (first) this.element.style.transition = 'none';
    this.element.classList.toggle('board--turned', turned);
    this.turned = turned;
    this.renderCoordinates(turned);
    if (first) {
      // Apply the initial orientation without animating, then restore transitions.
      void this.element.offsetWidth;
      this.element.style.transition = '';
    }
  }

  private renderCoordinates(turned: boolean): void {
    for (const el of this.element.querySelectorAll('.board__coord')) el.remove();
    const bottomRank = turned ? '8' : '1';
    const leftFile = turned ? 'h' : 'a';
    for (const [square, el] of this.squares) {
      if (square[1] === bottomRank) {
        el.append(this.coordinate('file', square[0] ?? ''));
      }
      if (square[0] === leftFile) {
        el.append(this.coordinate('rank', square[1] ?? ''));
      }
    }
  }

  private coordinate(kind: 'file' | 'rank', text: string): HTMLElement {
    const el = document.createElement('span');
    el.className = `board__coord board__coord--${kind}`;
    el.setAttribute('aria-hidden', 'true');
    el.textContent = text;
    return el;
  }

  private renderSquares(state: BoardRenderState): void {
    const targets = new Map(state.targets.map((t) => [t.to, t]));
    for (const [square, el] of this.squares) {
      el.classList.toggle(
        'board__square--last',
        state.lastMove?.from === square || state.lastMove?.to === square,
      );
      el.classList.toggle('board__square--selected', state.selected === square);
      el.classList.toggle('board__square--check', state.checkSquare === square);
      el.querySelector('.board__marker')?.remove();
      const target = targets.get(square);
      if (target) {
        const marker = document.createElement('span');
        marker.className = `board__marker board__marker--${target.isCapture ? 'ring' : 'dot'}`;
        el.append(marker);
      }
      el.dataset['target'] = target ? 'true' : 'false';
    }
  }

  private renderPieces(state: BoardRenderState): void {
    const previous = this.tokens;
    const next = new Map<Square, HTMLElement>();
    const unplaced: PlacedPiece[] = [];

    // Keep tokens whose piece did not move.
    for (const piece of state.pieces) {
      const token = previous.get(piece.square);
      if (token && token.dataset['piece'] === `${piece.color}${piece.type}`) {
        next.set(piece.square, token);
        previous.delete(piece.square);
      } else {
        unplaced.push(piece);
      }
    }

    // Move a leftover token of the same kind (prefer the last move's origin) so it animates.
    for (const piece of unplaced) {
      const kind = `${piece.color}${piece.type}`;
      let fromSquare: Square | undefined;
      const lastFrom = state.lastMove?.from;
      if (lastFrom && previous.get(lastFrom)?.dataset['piece'] === kind) {
        fromSquare = lastFrom;
      } else {
        fromSquare = [...previous.entries()].find(([, t]) => t.dataset['piece'] === kind)?.[0];
      }
      let token: HTMLElement;
      if (fromSquare) {
        token = previous.get(fromSquare) as HTMLElement;
        previous.delete(fromSquare);
      } else {
        token = createToken(piece, this.art);
        setTokenCell(token, piece.square);
        this.piecesLayer.append(token);
      }
      next.set(piece.square, token);
    }

    for (const token of previous.values()) token.remove();

    for (const [square, token] of next) {
      const piece = state.pieces.find((p) => p.square === square);
      if (!piece) continue;
      setTokenCell(token, square);
      token.dataset['square'] = square;
      token.setAttribute('aria-label', pieceLabel(piece, square, this.art));
    }
    this.tokens = next;
  }
}
