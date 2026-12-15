import { COLOR_NAMES, PIECE_TYPE_NAMES } from '../../core/roster';
import type { Color, PromotionPiece } from '../../core/types';
import { createToken, type ArtSource } from '../board/tokens';
import { ornament } from './ornaments';

export interface DialogAction {
  label: string;
  onSelect: () => void;
  primary?: boolean;
  disabled?: boolean;
  /** Stable hook for tests and styling: rendered as data-action. */
  id?: string;
}

/** Where a dialog appears: centred, or on one player's half in face-to-face mode. */
export type DialogPlacement = 'center' | 'top' | 'bottom';

export interface DialogOptions {
  host: HTMLElement;
  title: string;
  message?: string;
  content?: HTMLElement;
  actions?: DialogAction[];
  placement?: DialogPlacement;
  /** Rotate 180° to face the far player (FR-27). */
  rotated?: boolean;
  /** Repeat the title and message upside down for the far player (FR-27 shared overlays). */
  mirrored?: boolean;
  /** Tapping outside the dialog closes it and calls this. Omit to make it modal. */
  onDismiss?: () => void;
  className?: string;
}

export interface DialogHandle {
  readonly element: HTMLElement;
  close(): void;
}

function textBlock(title: string, message: string | undefined, extraClass = ''): HTMLElement {
  const block = document.createElement('div');
  block.className = `dialog__text ${extraClass}`.trim();
  const heading = document.createElement('h2');
  heading.className = 'dialog__title';
  heading.textContent = title;
  block.append(heading);
  if (message) {
    const p = document.createElement('p');
    p.className = 'dialog__message';
    p.textContent = message;
    block.append(p);
  }
  return block;
}

export function showDialog(options: DialogOptions): DialogHandle {
  const overlay = document.createElement('div');
  overlay.className = `overlay overlay--${options.placement ?? 'center'}`;

  const dialog = document.createElement('div');
  dialog.className = `dialog ${options.className ?? ''}`.trim();
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', options.title);
  if (options.rotated) dialog.classList.add('dialog--rotated');

  if (options.mirrored) {
    dialog.append(textBlock(options.title, options.message, 'dialog__text--mirror'));
  }
  dialog.append(ornament('lotus'));
  dialog.append(textBlock(options.title, options.message));
  if (options.content) dialog.append(options.content);

  if (options.actions?.length) {
    const actions = document.createElement('div');
    actions.className = 'dialog__actions';
    for (const action of options.actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `btn${action.primary ? ' btn--primary' : ''}`;
      button.textContent = action.label;
      button.disabled = action.disabled ?? false;
      if (action.id) button.dataset['action'] = action.id;
      button.addEventListener('click', () => action.onSelect());
      actions.append(button);
    }
    dialog.append(actions);
  }

  overlay.append(dialog);
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    overlay.remove();
  };
  if (options.onDismiss) {
    const onDismiss = options.onDismiss;
    overlay.addEventListener('pointerdown', (e) => {
      if (e.target === overlay) {
        e.preventDefault();
        close();
        onDismiss();
      }
    });
  }
  options.host.append(overlay);
  dialog.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
  return { element: overlay, close };
}

/** A dismissable list of actions; choosing one closes the menu first. */
export function showMenu(options: {
  host: HTMLElement;
  title: string;
  items: DialogAction[];
  placement?: DialogPlacement;
  rotated?: boolean;
}): DialogHandle {
  let handle: DialogHandle | null = null;
  const items = options.items.map((item) => ({
    ...item,
    onSelect: () => {
      handle?.close();
      item.onSelect();
    },
  }));
  const dialogOptions: DialogOptions = {
    host: options.host,
    title: options.title,
    actions: items,
    placement: options.placement ?? 'center',
    className: 'dialog--menu',
    onDismiss: () => {},
  };
  if (options.rotated) dialogOptions.rotated = true;
  handle = showDialog(dialogOptions);
  return handle;
}

export interface PromotionPicker {
  /** Resolves with the chosen piece, or null when dismissed or closed. */
  readonly choice: Promise<PromotionPiece | null>;
  close(): void;
}

const PROMOTION_PIECES: readonly PromotionPiece[] = ['q', 'r', 'b', 'n'];

/** FR-10: choose the promotion piece; tapping outside puts the pawn back. */
export function showPromotionPicker(options: {
  host: HTMLElement;
  color: Color;
  art: ArtSource;
  placement?: DialogPlacement;
  rotated?: boolean;
}): PromotionPicker {
  let settle: (piece: PromotionPiece | null) => void = () => {};
  const choice = new Promise<PromotionPiece | null>((resolve) => {
    settle = resolve;
  });

  const content = document.createElement('div');
  content.className = 'promotion';
  let handle: DialogHandle | null = null;
  for (const type of PROMOTION_PIECES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'promotion__option';
    button.dataset['promotion'] = type;
    button.setAttribute(
      'aria-label',
      `Promote to ${PIECE_TYPE_NAMES[type]}, ${options.art.name(options.color, type)}`,
    );
    const token = createToken({ color: options.color, type }, options.art);
    token.classList.add('token--static');
    button.append(token);
    button.addEventListener('click', () => {
      handle?.close();
      settle(type);
    });
    content.append(button);
  }

  const dialogOptions: DialogOptions = {
    host: options.host,
    title: `Promote ${COLOR_NAMES[options.color].toLowerCase()} pawn`,
    content,
    placement: options.placement ?? 'center',
    onDismiss: () => settle(null),
    className: 'dialog--promotion',
  };
  if (options.rotated) dialogOptions.rotated = true;
  handle = showDialog(dialogOptions);
  const opened = handle;
  return {
    choice,
    close: () => {
      opened.close();
      settle(null);
    },
  };
}
