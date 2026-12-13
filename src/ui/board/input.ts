import type { LegalTarget } from '../../core/game';
import type { Square } from '../../core/types';
import { cellToSquare, type BoardView } from './board';

/** A pointer that moves less than this between down and up is a tap (02 §8.3). */
const TAP_SLOP_PX = 6;

export interface BoardInputHandlers {
  /** True when the piece on `square` may be picked up now (FR-8). */
  canSelect(square: Square): boolean;
  targetsFrom(square: Square): LegalTarget[];
  /** The user chose a legal destination for the selected piece. */
  onMove(from: Square, to: Square): void;
  /** Selection or its targets changed; the owner should re-render. */
  onSelectionChange(): void;
}

interface PointerGesture {
  pointerId: number;
  startX: number;
  startY: number;
  square: Square;
  /** Piece being pressed that may be dragged. */
  dragFrom: Square | null;
  wasSelected: boolean;
  /** Tapping here completes a move to this square. */
  moveTo: Square | null;
  dragging: boolean;
}

/** Tap-tap and drag-and-drop input over a BoardView (FR-8). */
export class BoardInput {
  private selectedSquare: Square | undefined;
  private selectedTargets: LegalTarget[] = [];
  private gesture: PointerGesture | null = null;

  constructor(
    private readonly board: BoardView,
    private readonly handlers: BoardInputHandlers,
  ) {
    const el = board.element;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerCancel);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get selected(): Square | undefined {
    return this.selectedSquare;
  }

  get targets(): readonly LegalTarget[] {
    return this.selectedTargets;
  }

  /** Clears the selection and cancels any drag in progress. */
  clear(): void {
    this.cancelGesture();
    if (this.selectedSquare === undefined) return;
    this.selectedSquare = undefined;
    this.selectedTargets = [];
    this.handlers.onSelectionChange();
  }

  dispose(): void {
    const el = this.board.element;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    el.removeEventListener('pointerup', this.onPointerUp);
    el.removeEventListener('pointercancel', this.onPointerCancel);
  }

  private select(square: Square): void {
    this.selectedSquare = square;
    this.selectedTargets = this.handlers.targetsFrom(square);
    this.handlers.onSelectionChange();
  }

  private isTarget(square: Square): boolean {
    return this.selectedTargets.some((t) => t.to === square);
  }

  /** Pointer position in the unrotated board's coordinate space. */
  private boardPoint(e: PointerEvent): { x: number; y: number; size: number } {
    const rect = this.board.element.getBoundingClientRect();
    const size = rect.width;
    let x = e.clientX - rect.left;
    let y = e.clientY - rect.top;
    if (this.board.isTurned) {
      x = size - x;
      y = size - y;
    }
    return { x, y, size };
  }

  private squareAt(e: PointerEvent): Square | null {
    const { x, y, size } = this.boardPoint(e);
    return cellToSquare(Math.floor((x / size) * 8), Math.floor((y / size) * 8));
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!e.isPrimary || e.button !== 0) return;
    const square = this.squareAt(e);
    if (!square) return;
    e.preventDefault();
    this.cancelGesture();

    const gesture: PointerGesture = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      square,
      dragFrom: null,
      wasSelected: this.selectedSquare === square,
      moveTo: null,
      dragging: false,
    };

    if (this.selectedSquare !== undefined && this.isTarget(square)) {
      gesture.moveTo = square;
    } else if (this.handlers.canSelect(square)) {
      if (!gesture.wasSelected) this.select(square);
      gesture.dragFrom = square;
    } else {
      this.clear();
    }
    this.gesture = gesture;
    this.board.element.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    const gesture = this.gesture;
    if (!gesture || e.pointerId !== gesture.pointerId || !gesture.dragFrom) return;
    if (!gesture.dragging) {
      const distance = Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY);
      if (distance < TAP_SLOP_PX) return;
      gesture.dragging = true;
      this.board.tokenAt(gesture.dragFrom)?.classList.add('token--dragging');
    }
    const token = this.board.tokenAt(gesture.dragFrom);
    if (!token) return;
    const { x, y, size } = this.boardPoint(e);
    const half = size / 16;
    token.style.transform = `translate(${x - half}px, ${y - half}px)`;
  };

  private onPointerUp = (e: PointerEvent): void => {
    const gesture = this.gesture;
    if (!gesture || e.pointerId !== gesture.pointerId) return;
    this.gesture = null;

    if (gesture.dragging && gesture.dragFrom) {
      const from = gesture.dragFrom;
      this.endDrag(from);
      const to = this.squareAt(e);
      if (to && to !== from && this.isTarget(to) && this.selectedSquare === from) {
        this.completeMove(from, to);
      } else if (to !== from) {
        this.clear();
      }
      return;
    }

    if (gesture.moveTo && this.selectedSquare !== undefined) {
      this.completeMove(this.selectedSquare, gesture.moveTo);
    } else if (gesture.wasSelected) {
      this.clear();
    }
  };

  private onPointerCancel = (e: PointerEvent): void => {
    if (this.gesture?.pointerId === e.pointerId) this.cancelGesture();
  };

  private completeMove(from: Square, to: Square): void {
    this.selectedSquare = undefined;
    this.selectedTargets = [];
    this.handlers.onMove(from, to);
    this.handlers.onSelectionChange();
  }

  private endDrag(from: Square): void {
    this.board.tokenAt(from)?.classList.remove('token--dragging');
    this.board.resetToken(from);
  }

  private cancelGesture(): void {
    const gesture = this.gesture;
    this.gesture = null;
    if (gesture?.dragging && gesture.dragFrom) this.endDrag(gesture.dragFrom);
  }
}
