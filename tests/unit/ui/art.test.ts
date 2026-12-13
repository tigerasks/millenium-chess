import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ManifestArt, parseManifest } from '../../../src/ui/board/art';

describe('parseManifest', () => {
  it('reads the shipped manifest with every file null', () => {
    const raw: unknown = JSON.parse(
      readFileSync(resolve(__dirname, '../../../public/pieces/manifest.json'), 'utf8'),
    );
    const manifest = parseManifest(raw);
    expect(Object.keys(manifest)).toHaveLength(12);
    expect(Object.values(manifest).every((e) => e.file === null)).toBe(true);
    expect(manifest['wQ']?.name).toBe('Slifer the Sky Dragon');
    expect(manifest['bN']?.name).toBe('Viser Des');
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
