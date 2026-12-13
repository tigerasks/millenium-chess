import { pieceKey } from '../../core/roster';
import type { Color, PieceType } from '../../core/types';
import type { ArtSource } from './tokens';

/** `public/pieces/manifest.json`: piece key (e.g. "wQ") → art file name or null (02 §9). */
export type ArtManifest = Record<string, { name: string; file: string | null }>;

const IMAGE_FILE = /^[\w.-]+\.(png|webp|jpe?g)$/i;

/** Keeps only well-formed entries; anything else means "no art" for that piece. */
export function parseManifest(data: unknown): ArtManifest {
  const manifest: ArtManifest = {};
  if (typeof data !== 'object' || data === null) return manifest;
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (!/^[wb][KQRBNP]$/.test(key) || typeof value !== 'object' || value === null) continue;
    const entry = value as Record<string, unknown>;
    const name = typeof entry['name'] === 'string' ? entry['name'] : key;
    const file =
      typeof entry['file'] === 'string' && IMAGE_FILE.test(entry['file']) ? entry['file'] : null;
    manifest[key] = { name, file };
  }
  return manifest;
}

/** Art from the manifest; a file that fails to load falls back to the placeholder, logged once. */
export class ManifestArt implements ArtSource {
  private readonly broken = new Set<string>();

  constructor(
    private readonly manifest: ArtManifest,
    private readonly baseUrl: string,
    private readonly warn: (message: string) => void = (m) => console.warn(m),
  ) {}

  url(color: Color, type: PieceType): string | null {
    const key = pieceKey(color, type);
    const file = this.manifest[key]?.file;
    if (!file || this.broken.has(key)) return null;
    return `${this.baseUrl}pieces/${file}`;
  }

  markBroken(color: Color, type: PieceType): void {
    const key = pieceKey(color, type);
    if (this.broken.has(key)) return;
    this.broken.add(key);
    this.warn(`Piece art for ${key} could not be loaded; using the placeholder.`);
  }
}

/** Fetches the manifest; resolves with an empty one if it is missing or invalid. */
export async function loadArt(baseUrl: string): Promise<ManifestArt> {
  try {
    const response = await fetch(`${baseUrl}pieces/manifest.json`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return new ManifestArt(parseManifest(await response.json()), baseUrl);
  } catch (error) {
    console.warn('Piece art manifest unavailable; using placeholders.', error);
    return new ManifestArt({}, baseUrl);
  }
}
