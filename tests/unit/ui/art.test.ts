import { describe, expect, it } from 'vitest';
import { FALLBACK_ROSTER, type Duellist } from '../../../src/core/duellists';
import { DuellistArt, avatarUrl } from '../../../src/ui/board/art';

const [yugi, marik] = FALLBACK_ROSTER as [Duellist, Duellist];

function withArt(duellist: Duellist): Duellist {
  const pieces = { ...duellist.pieces };
  pieces.q = { name: `${duellist.name} queen`, file: `${duellist.id}/q.jpg` };
  return { ...duellist, avatar: `${duellist.id}/avatar.jpg`, pieces };
}

describe('DuellistArt', () => {
  it("uses each colour's duellist", () => {
    const art = new DuellistArt({ w: withArt(yugi), b: withArt(marik) }, '/repo/');
    expect(art.url('w', 'q')).toBe('/repo/duellists/yami-yugi/q.jpg');
    expect(art.url('b', 'q')).toBe('/repo/duellists/marik/q.jpg');
    expect(art.url('w', 'p')).toBeNull();
    expect(art.name('b', 'q')).toBe('Marik queen');
    expect(art.name('w', 'k')).toBe('Yami Yugi');
  });

  it('supports the same duellist on both sides', () => {
    const kaiba = withArt(yugi);
    const art = new DuellistArt({ w: kaiba, b: kaiba }, '/');
    expect(art.url('w', 'q')).toBe(art.url('b', 'q'));
  });

  it('falls back to the placeholder after a load failure, warning once', () => {
    const warnings: string[] = [];
    const art = new DuellistArt({ w: withArt(yugi), b: withArt(marik) }, '/', (m) =>
      warnings.push(m),
    );
    art.markBroken('w', 'q');
    art.markBroken('w', 'q');
    expect(art.url('w', 'q')).toBeNull();
    expect(art.url('b', 'q')).not.toBeNull();
    expect(warnings).toHaveLength(1);
  });

  it('builds avatar URLs', () => {
    expect(avatarUrl(withArt(marik), '/x/')).toBe('/x/duellists/marik/avatar.jpg');
    expect(avatarUrl(yugi, '/x/')).toBeNull();
  });
});
