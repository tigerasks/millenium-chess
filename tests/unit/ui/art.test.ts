import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ManifestArt, parseManifest } from '../../../src/ui/board/art';

const PIECES = resolve(__dirname, '../../../public/pieces');

describe('parseManifest', () => {
  it('reads the shipped manifest with art for every piece', () => {
    const raw: unknown = JSON.parse(readFileSync(join(PIECES, 'manifest.json'), 'utf8'));
    const manifest = parseManifest(raw);
    expect(Object.keys(manifest)).toHaveLength(12);
    expect(manifest['wQ']?.name).toBe('Slifer the Sky Dragon');
    expect(manifest['bN']?.name).toBe('Viser Des');
    for (const [key, entry] of Object.entries(manifest)) {
      expect(entry.file, key).not.toBeNull();
      expect(existsSync(join(PIECES, entry.file ?? '')), `${key}: ${entry.file}`).toBe(true);
    }
  });

  it('accepts image files and rejects anything else', () => {
    const manifest = parseManifest({
      wQ: { name: 'Q', file: 'slifer.webp' },
      wK: { name: 'K', file: '../escape.png' },
      wR: { name: 'R', file: 'notes.txt' },
      xQ: { name: 'bad key', file: 'a.png' },
      bP: 'nonsense',
    });
    expect(manifest).toEqual({
      wQ: { name: 'Q', file: 'slifer.webp' },
      wK: { name: 'K', file: null },
      wR: { name: 'R', file: null },
    });
  });

  it('tolerates invalid input', () => {
    expect(parseManifest(null)).toEqual({});
    expect(parseManifest([1, 2])).toEqual({});
  });
});

describe('ManifestArt', () => {
  it('builds URLs under the base path', () => {
    const art = new ManifestArt({ wQ: { name: 'Q', file: 'slifer.png' } }, '/repo/');
    expect(art.url('w', 'q')).toBe('/repo/pieces/slifer.png');
    expect(art.url('b', 'q')).toBeNull();
  });

  it('falls back to the placeholder after a load failure, warning once', () => {
    const warnings: string[] = [];
    const art = new ManifestArt({ wQ: { name: 'Q', file: 'slifer.png' } }, '/', (m) =>
      warnings.push(m),
    );
    art.markBroken('w', 'q');
    art.markBroken('w', 'q');
    expect(art.url('w', 'q')).toBeNull();
    expect(warnings).toHaveLength(1);
  });
});
