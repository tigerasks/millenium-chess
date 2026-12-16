import type { Color, PieceType } from '../../core/types';
import { createToken, type ArtSource } from '../board/tokens';

/** Length of the whole battle; matches the CSS timeline in screens.css (02 §8.8). */
export const BATTLE_MS = 1400;

export interface Fighter {
  color: Color;
  type: PieceType;
}

function card(fighter: Fighter, art: ArtSource, role: 'attacker' | 'defender'): HTMLElement {
  const el = document.createElement('div');
  el.className = `battle__card battle__card--${role} battle__card--${fighter.color}`;
  const url = art.url(fighter.color, fighter.type);
  const figure = document.createElement('div');
  figure.className = 'battle__figure';
  if (url && role === 'defender') {
    figure.classList.add('battle__figure--shatter');
    const ring = document.createElement('span');
    ring.className = 'battle__ring';
    figure.append(ring);
    // Four quarters of the art, which fly apart when it shatters.
    for (const quarter of ['tl', 'tr', 'bl', 'br']) {
      const shard = document.createElement('span');
      shard.className = `battle__shard battle__shard--${quarter}`;
      shard.style.backgroundImage = `url("${url}")`;
      figure.append(shard);
    }
  } else {
    const token = createToken({ color: fighter.color, type: fighter.type }, art);
    token.classList.add('token--static', 'battle__token');
    token.removeAttribute('role');
    figure.append(token);
  }
  if (!url && role === 'defender') figure.classList.add('battle__figure--fade');
  const name = document.createElement('span');
  name.className = 'battle__name';
  name.textContent = art.name(fighter.color, fighter.type);
  el.append(figure, name);
  return el;
}

/**
 * FR-45: a short Sacred Cards-style battle over the board when a piece is captured. Purely
 * visual: it never touches game state, and tapping it skips it.
 */
export class CaptureBattle {
  private current: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly host: HTMLElement,
    private readonly art: ArtSource,
  ) {}

  play(attacker: Fighter, defender: Fighter, flipped: boolean): void {
    this.stop();
    const overlay = document.createElement('div');
    overlay.className = `battle${flipped ? ' battle--flipped' : ''}`;
    overlay.setAttribute('role', 'img');
    overlay.setAttribute(
      'aria-label',
      `${this.art.name(attacker.color, attacker.type)} captures ${this.art.name(defender.color, defender.type)}`,
    );
    const stage = document.createElement('div');
    stage.className = 'battle__stage';
    const flash = document.createElement('div');
    flash.className = 'battle__flash';
    stage.append(card(attacker, this.art, 'attacker'), card(defender, this.art, 'defender'));
    overlay.append(stage, flash);
    overlay.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.stop();
    });
    this.host.append(overlay);
    this.current = overlay;
    this.timer = setTimeout(() => this.stop(), BATTLE_MS);
  }

  stop(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.current?.remove();
    this.current = null;
  }
}
