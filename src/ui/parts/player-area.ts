import { LOW_TIME_MS } from '../../app/session';
import type { Color, PieceType } from '../../core/types';
import { createToken, type ArtSource } from '../board/tokens';
import { formatClock } from './clock-format';

export interface PlayerAreaState {
  clockMs: number;
  running: boolean;
  /** Opponent pieces this side has captured, most valuable first. */
  captured: readonly PieceType[];
  /** Material lead in points, shown as +N when positive. */
  lead: number;
}

/** Avatar, label, captured pieces with material lead, and clock for one side (FR-13, FR-35). */
export class PlayerArea {
  readonly element: HTMLElement;
  /** Slot for per-player controls (menus, draw-offer answers) added by the screen. */
  readonly extra: HTMLElement;
  /** Slot right before the clock, for the Pause button (FR-24). */
  readonly clockControls: HTMLElement;
  private readonly labelEl: HTMLElement;
  private readonly capturedEl: HTMLElement;
  private readonly leadEl: HTMLElement;
  private readonly materialEl: HTMLElement;
  private readonly noticeEl: HTMLElement;
  private readonly clockEl: HTMLElement;
  private capturedKey = '';
  private unlimited = false;

  constructor(
    readonly color: Color,
    label: string,
    private readonly art: ArtSource,
  ) {
    this.element = document.createElement('section');
    this.element.className = `player player--${color}`;
    this.element.dataset['color'] = color;

    const avatar = createToken({ color, type: 'k' }, art);
    avatar.classList.add('token--static', 'player__avatar');
    avatar.setAttribute('aria-hidden', 'true');

    const info = document.createElement('div');
    info.className = 'player__info';
    this.labelEl = document.createElement('div');
    this.labelEl.className = 'player__label';
    const material = document.createElement('div');
    material.className = 'player__material';
    this.materialEl = material;
    this.noticeEl = document.createElement('div');
    this.noticeEl.className = 'player__notice';
    this.noticeEl.setAttribute('role', 'status');
    this.noticeEl.hidden = true;
    this.capturedEl = document.createElement('span');
    this.capturedEl.className = 'player__captured';
    this.leadEl = document.createElement('span');
    this.leadEl.className = 'player__lead';
    material.append(this.capturedEl, this.leadEl);
    info.append(this.labelEl, material, this.noticeEl);

    this.extra = document.createElement('div');
    this.extra.className = 'player__extra';

    this.clockEl = document.createElement('div');
    this.clockEl.className = 'player__clock';
    this.clockEl.setAttribute('role', 'timer');
    this.clockEl.dataset['clock'] = color;

    this.clockControls = document.createElement('div');
    this.clockControls.className = 'player__clock-controls';

    this.element.append(avatar, info, this.extra, this.clockControls, this.clockEl);
    this.setLabel(label);
  }

  setLabel(label: string): void {
    this.labelEl.textContent = label;
    this.clockEl.setAttribute('aria-label', `${label} clock`);
  }

  /** Shows a short message in place of the captured pieces, or restores them with null. */
  setNotice(text: string | null): void {
    this.noticeEl.textContent = text ?? '';
    this.noticeEl.hidden = text === null;
    this.materialEl.hidden = text !== null;
  }

  update(state: PlayerAreaState): void {
    this.updateClock(state.clockMs, state.running);
    const key = state.captured.join('');
    if (key !== this.capturedKey) {
      this.capturedKey = key;
      const opponent: Color = this.color === 'w' ? 'b' : 'w';
      this.capturedEl.replaceChildren(
        ...state.captured.map((type) => {
          const token = createToken({ color: opponent, type }, this.art);
          token.classList.add('token--static', 'token--mini');
          return token;
        }),
      );
    }
    this.leadEl.textContent = state.lead > 0 ? `+${state.lead}` : '';
  }

  /** FR-39: no clock; shows ∞ instead of the time. */
  setUnlimited(): void {
    this.unlimited = true;
    this.clockEl.textContent = '\u221E';
    this.clockEl.classList.add('player__clock--unlimited');
    this.clockEl.removeAttribute('role');
    this.clockEl.setAttribute('aria-label', 'No clock');
  }

  updateClock(ms: number, running: boolean): void {
    if (this.unlimited) return;
    const text = formatClock(ms);
    if (this.clockEl.textContent !== text) this.clockEl.textContent = text;
    this.clockEl.classList.toggle('player__clock--running', running);
    this.clockEl.classList.toggle('player__clock--low', ms < LOW_TIME_MS);
    this.element.classList.toggle('player--active', running);
  }
}
