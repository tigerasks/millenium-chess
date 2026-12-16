import { parseRoster, type Duellist, type Mood, type ParsedRoster } from '../../core/duellists';
import { pieceKey } from '../../core/roster';
import type { Color, PieceType } from '../../core/types';
import type { ArtSource } from './tokens';

/** Fetches and validates `public/duellists/roster.json`; falls back to the default match. */
export async function loadRoster(baseUrl: string): Promise<ParsedRoster> {
  try {
    const response = await fetch(`${baseUrl}duellists/roster.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const parsed = parseRoster(await response.json());
    if (parsed.skipped > 0) {
      console.warn(`Skipped ${parsed.skipped} invalid duellist entries in roster.json.`);
    }
    return parsed;
  } catch (error) {
    console.warn('Duellist roster unavailable; using placeholders.', error);
    return parseRoster(null);
  }
}

/** URL of a duellist's small portrait, or null (FR-36). */
export function avatarUrl(duellist: Duellist, baseUrl: string): string | null {
  return duellist.avatar ? `${baseUrl}duellists/${duellist.avatar}` : null;
}

/**
 * Art for one game: each colour's pieces come from its duellist (FR-38). An image that fails to
 * load falls back to the placeholder for that piece, logged once.
 */
export class DuellistArt implements ArtSource {
  private readonly broken = new Set<string>();

  constructor(
    private readonly duellists: Readonly<Record<Color, Duellist>>,
    private readonly baseUrl: string,
    private readonly warn: (message: string) => void = (m) => console.warn(m),
  ) {}

  url(color: Color, type: PieceType): string | null {
    const file = this.duellists[color].pieces[type].file;
    if (!file || this.broken.has(pieceKey(color, type))) return null;
    return `${this.baseUrl}duellists/${file}`;
  }

  name(color: Color, type: PieceType): string {
    return this.duellists[color].pieces[type].name;
  }

  portrait(color: Color, mood: Mood): string | null {
    const file = this.duellists[color].moods?.[mood];
    return file ? `${this.baseUrl}duellists/${file}` : null;
  }

  duellistName(color: Color): string {
    return this.duellists[color].name;
  }

  markBroken(color: Color, type: PieceType): void {
    const key = pieceKey(color, type);
    if (this.broken.has(key)) return;
    this.broken.add(key);
    const duellist = this.duellists[color];
    this.warn(`Art for ${duellist.name}'s ${duellist.pieces[type].name} could not be loaded.`);
  }
}
