import type { Mood } from '../../core/duellists';
import type { Color, Outcome } from '../../core/types';
import { createToken, type ArtSource } from '../board/tokens';

/** FR-20: the winner is happy; the loser, and both sides of a draw, are upset. */
export function moodFor(color: Color, outcome: Outcome): Mood {
  return outcome.winner === color ? 'happy' : 'upset';
}

function portrait(color: Color, outcome: Outcome, art: ArtSource, name: string): HTMLElement {
  const mood = moodFor(color, outcome);
  const figure = document.createElement('figure');
  figure.className = `portrait portrait--${color} portrait--${mood}`;
  figure.dataset['mood'] = mood;
  const url = art.portrait?.(color, mood) ?? null;
  if (url) {
    const img = document.createElement('img');
    img.className = 'portrait__image';
    img.src = url;
    img.alt = '';
    img.addEventListener('error', () => img.replaceWith(kingToken(color, art)));
    figure.append(img);
  } else {
    figure.append(kingToken(color, art));
  }
  const caption = document.createElement('figcaption');
  caption.className = 'portrait__name';
  caption.textContent = name;
  figure.append(caption);
  return figure;
}

function kingToken(color: Color, art: ArtSource): HTMLElement {
  const token = createToken({ color, type: 'k' }, art);
  token.classList.add('token--static', 'portrait__image');
  token.removeAttribute('role');
  return token;
}

/**
 * Adds both duellists' portraits around the game-over dialog (FR-20). They are decorative: the
 * dialog's headline already names the result.
 */
export function addGameOverPortraits(
  overlay: HTMLElement,
  outcome: Outcome,
  art: ArtSource,
  names: Readonly<Record<Color, string>>,
  faceToFace: boolean,
): void {
  overlay.classList.add('overlay--game-over');
  if (faceToFace) overlay.classList.add('overlay--face-to-face');
  for (const color of ['w', 'b'] as const) {
    const figure = portrait(color, outcome, art, art.duellistName?.(color) ?? names[color]);
    figure.setAttribute('aria-hidden', 'true');
    overlay.append(figure);
  }
}
