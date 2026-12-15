import type { Duellist, DuellistChoice } from '../../core/duellists';
import { avatarUrl } from '../board/art';
import { showDialog, type DialogHandle } from './dialogs';

interface PickerOption {
  id: DuellistChoice;
  name: string;
  picture: string | null;
}

/** A horizontal movement this long, and this straight, counts as a swipe (02 §8.6). */
const SWIPE_MIN_X = 40;
const SWIPE_MAX_Y = 30;

let pickerId = 0;

/** Steps an index around a list of `length`, wrapping at both ends. */
export function wrapIndex(index: number, delta: number, length: number): number {
  return (((index + delta) % length) + length) % length;
}

function portrait(option: PickerOption, className: string): HTMLElement {
  const frame = document.createElement('span');
  frame.className = className;
  if (option.picture) {
    const img = document.createElement('img');
    img.src = option.picture;
    img.alt = '';
    img.draggable = false;
    frame.append(img);
  } else {
    frame.textContent = option.name.charAt(0);
  }
  return frame;
}

/**
 * FR-36: shows one duellist (portrait and name). Arrows, swipes and Left/Right step through
 * Random and the roster in popularity order, wrapping; tapping the portrait opens a grid.
 */
export class DuellistPicker {
  readonly element: HTMLFieldSetElement;
  private readonly options: PickerOption[];
  private index: number;
  private readonly current: HTMLButtonElement;
  private readonly announcer: HTMLElement;
  private panel: DialogHandle | null = null;
  private suppressClick = false;

  constructor(options: {
    legend: string;
    roster: readonly Duellist[];
    value: DuellistChoice;
    baseUrl: string;
    /** Where the selection grid opens. */
    host: HTMLElement;
  }) {
    this.options = [
      { id: 'random', name: 'Random', picture: `${options.baseUrl}duellists/random.svg` },
      ...options.roster.map((d) => ({
        id: d.id,
        name: d.name,
        picture: avatarUrl(d, options.baseUrl),
      })),
    ];
    this.index = Math.max(
      0,
      this.options.findIndex((o) => o.id === options.value),
    );
    const id = `duellist-picker-${++pickerId}`;

    this.element = document.createElement('fieldset');
    this.element.className = 'field duellist-picker';
    const legend = document.createElement('legend');
    legend.className = 'field__legend';
    legend.id = `${id}-legend`;
    legend.textContent = options.legend;

    const row = document.createElement('div');
    row.className = 'duellist-picker__row';
    const prev = this.arrow('prev', 'Previous duellist', '‹', -1);
    const next = this.arrow('next', 'Next duellist', '›', 1);
    this.current = document.createElement('button');
    this.current.type = 'button';
    this.current.className = 'duellist-picker__current';
    this.current.setAttribute('aria-haspopup', 'dialog');
    this.current.setAttribute('aria-describedby', `${id}-legend`);
    row.append(prev, this.current, next);

    this.announcer = document.createElement('span');
    this.announcer.className = 'visually-hidden';
    this.announcer.setAttribute('aria-live', 'polite');

    this.element.append(legend, row, this.announcer);
    this.bindGestures(options.host);
    this.render(0);
  }

  /** The chosen duellist id, or 'random'. */
  get value(): DuellistChoice {
    return this.selected.id;
  }

  private get selected(): PickerOption {
    return this.options[this.index] as PickerOption;
  }

  private arrow(name: string, label: string, icon: string, delta: number): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `btn btn--icon duellist-picker__arrow duellist-picker__arrow--${name}`;
    button.dataset['action'] = `duellist-${name}`;
    button.setAttribute('aria-label', label);
    button.textContent = icon;
    button.addEventListener('click', () => this.step(delta));
    return button;
  }

  private step(delta: number): void {
    this.index = wrapIndex(this.index, delta, this.options.length);
    this.render(delta);
  }

  private select(index: number): void {
    const delta = index === this.index ? 0 : index > this.index ? 1 : -1;
    this.index = index;
    this.render(delta);
  }

  private render(direction: number): void {
    const option = this.selected;
    const card = document.createElement('span');
    card.className = 'duellist-picker__card';
    if (direction !== 0) {
      card.classList.add(`duellist-picker__card--from-${direction > 0 ? 'right' : 'left'}`);
    }
    const name = document.createElement('span');
    name.className = 'duellist-picker__name';
    name.textContent = option.name;
    card.append(portrait(option, 'duellist-picker__portrait'), name);
    this.current.replaceChildren(card);
    this.current.dataset['duellist'] = option.id;
    this.current.setAttribute('aria-label', `${option.name}. Show all duellists`);
    if (direction !== 0) this.announcer.textContent = option.name;
  }

  private bindGestures(host: HTMLElement): void {
    let start: { x: number; y: number; id: number } | null = null;
    this.current.addEventListener('pointerdown', (e) => {
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    });
    this.current.addEventListener('pointerup', (e) => {
      if (!start || start.id !== e.pointerId) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) >= SWIPE_MIN_X && Math.abs(dy) < SWIPE_MAX_Y) {
        this.suppressClick = true;
        this.step(dx < 0 ? 1 : -1);
      }
    });
    this.current.addEventListener('pointercancel', () => {
      start = null;
    });
    this.current.addEventListener('click', () => {
      if (this.suppressClick) {
        this.suppressClick = false;
        return;
      }
      this.openPanel(host);
    });
    this.element.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        this.step(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
  }

  /** The grid of every option in the same order; tapping one selects it (FR-36). */
  private openPanel(host: HTMLElement): void {
    this.panel?.close();
    const grid = document.createElement('div');
    grid.className = 'duellist-grid';
    this.options.forEach((option, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'duellist-grid__option';
      button.dataset['duellist'] = option.id;
      button.setAttribute('aria-pressed', String(i === this.index));
      const name = document.createElement('span');
      name.className = 'duellist-grid__name';
      name.textContent = option.name;
      button.append(portrait(option, 'duellist-grid__portrait'), name);
      button.addEventListener('click', () => {
        this.panel?.close();
        this.panel = null;
        this.select(i);
        this.current.focus({ preventScroll: true });
      });
      grid.append(button);
    });
    const legend = this.element.querySelector('legend')?.textContent ?? 'Duellist';
    this.panel = showDialog({
      host,
      title: legend,
      content: grid,
      className: 'dialog--duellists',
      onDismiss: () => {
        this.panel = null;
      },
    });
    grid.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
  }
}
