import type { BookMove, OpeningState } from '../../core/openings';
import { showDialog, type DialogHandle, type DialogPlacement } from './dialogs';

export type PanelState =
  | OpeningState
  | { kind: 'loading' }
  | { kind: 'error' }
  /** A game started from a non-standard position (test hook) never matches the book. */
  | { kind: 'custom-start' };

interface PanelText {
  heading: string;
  eco: string | null;
  body: string;
  about: string | null;
  bookMoves: BookMove[];
}

function text(state: PanelState): PanelText {
  const none = { eco: null, about: null, bookMoves: [] };
  switch (state.kind) {
    case 'loading':
      return { ...none, heading: 'Opening trainer', body: 'Loading openings…' };
    case 'error':
      return { ...none, heading: 'Opening trainer', body: "The opening book couldn't load." };
    case 'custom-start':
      return {
        ...none,
        heading: 'Out of book',
        body: "This game didn't start from the standard position.",
      };
    case 'start':
      return {
        ...none,
        heading: 'Starting position',
        body: 'White chooses an opening. Tap a piece to begin.',
        bookMoves: state.bookMoves,
      };
    case 'out': {
      const after = state.lastOpening ? `, after the ${state.lastOpening.name}` : '';
      return {
        ...none,
        heading: 'Out of book',
        body: `Left the book with ${state.leftWith}${after}.`,
      };
    }
    case 'book': {
      const name = state.opening?.name ?? 'Opening';
      const fallback = state.opening
        ? `A book move in the ${state.opening.name}.${state.familyNote ? ` ${state.familyNote}` : ''}`
        : 'A book move.';
      return {
        heading: name,
        eco: state.opening?.eco ?? null,
        body: `${state.lastMove}: ${state.note ?? fallback}`,
        about: state.familyNote,
        bookMoves: state.bookMoves,
      };
    }
  }
}

/**
 * FR-41: names the opening and explains the last move, above the move list. Tapping it shows the
 * full text; "Book moves (n)" reveals the book continuations on request only.
 */
export class OpeningPanel {
  readonly element: HTMLElement;
  private readonly summary: HTMLButtonElement;
  private readonly ecoEl: HTMLElement;
  private readonly headingEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly bookButton: HTMLButtonElement;
  private readonly prevButton: HTMLButtonElement;
  private readonly nextButton: HTMLButtonElement;
  private current: PanelText = text({ kind: 'loading' });
  private dialog: DialogHandle | null = null;

  constructor(
    private readonly host: HTMLElement,
    /** Where a dialog for the player to move appears (FR-27 face-to-face). */
    private readonly placement: () => { placement: DialogPlacement; rotated: boolean },
    /** Step through the explanations of earlier or later moves (FR-41). */
    navigate: (direction: -1 | 1) => void = () => {},
  ) {
    this.element = document.createElement('section');
    this.element.className = 'opening';
    this.element.setAttribute('aria-label', 'Opening trainer');

    const top = document.createElement('div');
    top.className = 'opening__top';
    this.summary = document.createElement('button');
    this.summary.type = 'button';
    this.summary.className = 'opening__summary';
    this.summary.dataset['action'] = 'opening-details';
    this.summary.setAttribute('aria-live', 'polite');
    const heading = document.createElement('span');
    heading.className = 'opening__heading';
    this.ecoEl = document.createElement('span');
    this.ecoEl.className = 'opening__eco';
    this.headingEl = document.createElement('span');
    this.headingEl.className = 'opening__name';
    heading.append(this.ecoEl, this.headingEl);
    this.bodyEl = document.createElement('span');
    this.bodyEl.className = 'opening__body';
    this.summary.append(heading, this.bodyEl);
    this.summary.addEventListener('click', () => this.openDetails());

    this.bookButton = document.createElement('button');
    this.bookButton.type = 'button';
    this.bookButton.className = 'btn btn--small opening__book-moves';
    this.bookButton.dataset['action'] = 'book-moves';
    this.bookButton.addEventListener('click', () => this.openBookMoves());

    const main = document.createElement('div');
    main.className = 'opening__main';
    main.append(this.summary, this.bookButton);
    this.prevButton = this.arrow('prev', 'Previous explanation', '\u2039', () => navigate(-1));
    this.nextButton = this.arrow('next', 'Next explanation', '\u203A', () => navigate(1));
    top.append(this.prevButton, main, this.nextButton);
    this.element.append(top);
    this.render();
  }

  private arrow(name: string, label: string, icon: string, onClick: () => void): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn btn--icon opening__nav opening__nav--${name}`;
    button.dataset['action'] = `explanation-${name}`;
    button.setAttribute('aria-label', label);
    button.textContent = icon;
    button.addEventListener('click', onClick);
    return button;
  }

  /** Enables the arrows that lead somewhere (FR-41). */
  setNavigation(canPrev: boolean, canNext: boolean): void {
    this.prevButton.disabled = !canPrev;
    this.nextButton.disabled = !canNext;
  }

  update(state: PanelState): void {
    const next = text(state);
    const changed =
      next.heading !== this.current.heading ||
      next.body !== this.current.body ||
      next.bookMoves.length !== this.current.bookMoves.length;
    this.current = next;
    if (changed) {
      // FR-41: the book-moves list closes after the next move.
      this.dialog?.close();
      this.dialog = null;
    }
    this.render();
  }

  /** Face-to-face: turn to face Black while Black is to move. */
  setFlipped(flipped: boolean): void {
    this.element.classList.toggle('opening--flipped', flipped);
  }

  dispose(): void {
    this.dialog?.close();
    this.element.remove();
  }

  private render(): void {
    const { heading, eco, body, bookMoves } = this.current;
    this.ecoEl.textContent = eco ? `${eco} · ` : '';
    this.headingEl.textContent = heading;
    this.bodyEl.textContent = body;
    this.bookButton.hidden = bookMoves.length === 0;
    this.bookButton.textContent = `Book moves (${bookMoves.length})`;
  }

  private openDetails(): void {
    const { heading, eco, body, about } = this.current;
    let content: HTMLElement | undefined;
    if (about) {
      content = document.createElement('div');
      content.className = 'opening-dialog__about';
      const title = document.createElement('h3');
      title.textContent = 'About this opening';
      const p = document.createElement('p');
      p.textContent = about;
      content.append(title, p);
    }
    this.showDialog({
      title: eco ? `${eco} · ${heading}` : heading,
      message: body,
      className: 'dialog--opening',
      ...(content ? { content } : {}),
    });
  }

  private openBookMoves(): void {
    const list = document.createElement('ol');
    list.className = 'book-moves';
    for (const move of this.current.bookMoves) {
      const item = document.createElement('li');
      item.className = 'book-moves__item';
      item.dataset['san'] = move.san;
      const san = document.createElement('strong');
      san.className = 'book-moves__san';
      san.textContent = move.san;
      const note = document.createElement('span');
      note.className = 'book-moves__note';
      note.textContent = move.note ?? 'No note yet.';
      item.append(san, note);
      list.append(item);
    }
    this.showDialog({ title: 'Book moves', content: list, className: 'dialog--book-moves' });
  }

  private showDialog(options: {
    title: string;
    message?: string;
    content?: HTMLElement;
    className: string;
  }): void {
    this.dialog?.close();
    const handle = showDialog({
      host: this.host,
      ...options,
      ...this.placement(),
      onDismiss: () => {
        if (this.dialog === handle) this.dialog = null;
      },
      actions: [
        {
          id: 'close',
          label: 'Close',
          onSelect: () => {
            handle.close();
            if (this.dialog === handle) this.dialog = null;
          },
        },
      ],
    });
    this.dialog = handle;
  }
}
