import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { pieceOn, startLocalGame, tap, tapMoves } from './helpers';

// 1×1 opaque PNG, served in place of owner-supplied art.
const TEST_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64',
);

interface RosterJson {
  duellists: { id: string; pieces: Record<string, { file: string | null }> }[];
}

/** Serves the shipped roster with every piece on placeholders except Yami Yugi's queen. */
async function useRoster(page: Page, queenFile: string): Promise<void> {
  await page.route('**/duellists/roster.json', async (route) => {
    const response = await route.fetch();
    const roster = (await response.json()) as RosterJson;
    for (const duellist of roster.duellists) {
      for (const piece of Object.values(duellist.pieces)) piece.file = null;
      if (duellist.id === 'yami-yugi' && duellist.pieces['q']) {
        duellist.pieces['q'].file = `yami-yugi/${queenFile}`;
      }
    }
    await route.fulfill({ response, json: roster });
  });
}

test('every piece shows the shipped card art', async ({ page }) => {
  await page.goto('./');
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await expect(page.locator('.board .token')).toHaveCount(32);
  await expect(page.locator('.board .token--placeholder')).toHaveCount(0);
  await expect(page.locator('.board .token__badge')).toHaveCount(32);
  await page.waitForFunction(() =>
    [...document.querySelectorAll<HTMLImageElement>('.board img.token__art')].every(
      (img) => img.complete && img.naturalWidth > 0,
    ),
  );
  await expect(pieceOn(page, 'e8').locator('img.token__art')).toHaveAttribute(
    'src',
    /duellists\/marik\/k\.jpg$/,
  );
});

test('the white queen shows supplied art with a gold ring and badge', async ({ page }) => {
  await useRoster(page, 'test-queen.png');
  await page.route('**/duellists/yami-yugi/test-queen.png', (route) =>
    route.fulfill({ body: TEST_PNG, contentType: 'image/png' }),
  );
  await page.goto('./');
  await startLocalGame(page, { orientation: 'Face-to-face' });

  const queen = pieceOn(page, 'd1');
  await expect(queen.locator('img.token__art')).toHaveJSProperty('complete', true);
  expect(
    await queen.locator('img.token__art').evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBe(1);
  await expect(queen).not.toHaveClass(/token--placeholder/);
  await expect(queen.locator('.token__badge')).toHaveText('♛︎');
  const ring = await queen
    .locator('.token__disc')
    .evaluate((el) => getComputedStyle(el).borderTopColor);
  expect(ring).toBe('rgb(212, 175, 55)');

  await expect(page.locator('.board .token--placeholder')).toHaveCount(31);
  await expect(pieceOn(page, 'd8')).toHaveClass(/token--placeholder/);
});

test('missing art falls back to the placeholder with one warning', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'warning') warnings.push(msg.text());
  });
  await useRoster(page, 'missing-queen.png');
  await page.goto('./');
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await expect(pieceOn(page, 'd1')).toHaveClass(/token--placeholder/);
  await expect(pieceOn(page, 'd1').locator('.token__glyph')).toHaveText('♛︎');
  // Re-render queens elsewhere: promotion picker tokens reuse the same art source.
  await page.evaluate(() => window.__mc?.loadPosition('8/P6k/8/8/8/8/8/K7 w - - 0 1'));
  await tap(page, 'a7');
  await tap(page, 'a8');
  await expect(page.locator('[data-promotion="q"] .token--placeholder')).toHaveCount(1);
  expect(warnings.filter((w) => w.includes('Slifer the Sky Dragon'))).toHaveLength(1);
});

test('all assets come from the site itself and headings use Cinzel', async ({ page }) => {
  const foreign: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!['data:', 'blob:'].includes(url.protocol) && url.origin !== 'http://localhost:4173') {
      foreign.push(request.url());
    }
  });
  await page.goto('./');
  await page.evaluate(() => document.fonts.ready);
  const title = page.getByRole('heading', { name: 'Millennium Chess' });
  await expect(title).toBeVisible();
  expect(await title.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/^Cinzel/);
  expect(await page.evaluate(() => document.fonts.check('700 34px Cinzel'))).toBe(true);
  await expect(page.locator('img.home__emblem')).toHaveAttribute('src', /favicon\.svg$/);
  // The subtitle names no duellists: players pick their own (FR-1).
  await expect(page.locator('.home__subtitle')).toHaveText("It's time to duel!");

  const favicon = await page.locator('link[rel="icon"]').getAttribute('href');
  expect(favicon).toMatch(/favicon\.svg$/);
  const svg = await page.evaluate((href) => fetch(href ?? '').then((r) => r.text()), favicon);
  expect(svg).toContain('Eye of Wdjat');

  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await expect(page.getByRole('heading', { name: 'Play vs Computer' })).toBeVisible();
  expect(foreign).toEqual([]);
});

const VIEWPORTS = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test('has no overflow or clipped controls', async ({ page }) => {
      const check = async (): Promise<void> => {
        const result = await page.evaluate(() => {
          const doc = document.documentElement;
          const clipped = [...document.querySelectorAll<HTMLElement>('button, .board')]
            .filter((el) => el.offsetParent !== null)
            .filter((el) => {
              const r = el.getBoundingClientRect();
              return r.left < -1 || r.right > window.innerWidth + 1 || r.top < -1;
            })
            .map((el) => el.dataset['action'] ?? el.className);
          return { overflow: doc.scrollWidth > doc.clientWidth, clipped };
        });
        expect(result).toEqual({ overflow: false, clipped: [] });
      };
      await page.goto('./');
      await check();
      await page.getByRole('button', { name: 'Play vs Computer' }).click();
      await check();
      await page.goto('./');
      await startLocalGame(page);
      await tapMoves(page, 'e2e4');
      await check();
      const game = await page.evaluate(() => {
        const visible = (el: Element | null) => el?.getBoundingClientRect();
        const board = visible(document.querySelector('.board'));
        const actions = visible(document.querySelector('.actions'));
        return { board, actions, height: window.innerHeight };
      });
      // Every control of the game screen fits in the viewport height.
      expect(game.actions?.bottom ?? Infinity).toBeLessThanOrEqual(game.height + 1);
      if (viewport.width === 1280) {
        const top = await page.locator('.game__slot--top').boundingBox();
        expect((game.board?.right ?? 0) <= (top?.x ?? 0)).toBe(true);
      }
    });
  });
}

test.describe('touch targets', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('interactive elements are at least 44×44', async ({ page }) => {
    const small = async (): Promise<string[]> =>
      page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            'button, .choice, input[type="number"], .board__square',
          ),
        ]
          .filter((el) => el.offsetParent !== null)
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width < 43.5 || r.height < 43.5;
          })
          .map((el) => `${el.className} ${el.textContent ?? ''}`.trim()),
      );
    await page.goto('./');
    expect(await small()).toEqual([]);
    await page.getByRole('button', { name: 'Play a Friend' }).click();
    await page.locator('[data-time-control="custom"]').click();
    expect(await small()).toEqual([]);
    await page.getByLabel('Face-to-face').check();
    await page.getByRole('button', { name: 'Play', exact: true }).click();
    await page.waitForFunction(() => window.__mc?.session != null);
    expect(await small()).toEqual([]);
  });
});

test('body text and clocks meet WCAG AA contrast', async ({ page }) => {
  await page.goto('./');
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'e2e4');
  await page.evaluate(() => window.__mc?.setClock(600_000, 5_000));
  const failures = await page.evaluate(() => {
    const parse = (c: string): number[] => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r = 0, g = 0, b = 0]: number[]): number => {
      const ch = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
    };
    const background = (el: Element | null): number[] => {
      for (let node = el; node; node = node.parentElement) {
        const rgba = parse(getComputedStyle(node).backgroundColor);
        if (rgba.length >= 3 && (rgba[3] ?? 1) > 0.5) return rgba;
      }
      return parse(getComputedStyle(document.documentElement).backgroundColor);
    };
    const selectors = [
      '.player__label',
      '.moves__san',
      '.moves__number',
      '.player__clock',
      '.board__coord',
    ];
    const out: string[] = [];
    for (const el of document.querySelectorAll(selectors.join(','))) {
      const style = getComputedStyle(el);
      const fg = lum(parse(style.color));
      const bg = lum(background(el));
      const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      if (ratio < (large ? 3 : 4.5))
        out.push(`${el.className} "${el.textContent}" ${ratio.toFixed(2)}`);
    }
    return out;
  });
  expect(failures).toEqual([]);
});
