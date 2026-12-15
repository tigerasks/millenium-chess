import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { area, pieceOn, playerArea, startLocalGame } from './helpers';

const PREFS_KEY = 'millennium-chess/v1/prefs';

/** Stores a local setup with the given duellists, as the setup screen would remember it. */
async function chooseLocalDuellists(page: Page, white: string, black: string): Promise<void> {
  await page.evaluate(
    ([key, w, b]) => {
      localStorage.setItem(
        key,
        JSON.stringify({
          localSetup: {
            orientation: 'face-to-face',
            timeControl: { baseMinutes: 10, incrementSeconds: 0 },
            white: w,
            black: b,
          },
        }),
      );
    },
    [PREFS_KEY, white, black] as const,
  );
  await page.reload();
}

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('the default match is Yami Yugi vs Marik', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await expect(area(page, 'bottom').locator('.player__label')).toHaveText('Yami Yugi');
  await expect(area(page, 'top').locator('.player__label')).toHaveText('Marik');
  await expect(pieceOn(page, 'd1').locator('img')).toHaveAttribute('src', /yami-yugi\/q\.jpg$/);
  await expect(pieceOn(page, 'd1')).toHaveAttribute(
    'aria-label',
    'White queen, Slifer the Sky Dragon, on d1',
  );
});

test('Kaiba vs Mai uses their art, names, headline and PGN', async ({ page }) => {
  await chooseLocalDuellists(page, 'kaiba', 'mai');
  await startLocalGame(page);
  for (const [square, file] of [
    ['e1', 'kaiba/k'],
    ['d1', 'kaiba/q'],
    ['a1', 'kaiba/r'],
    ['c1', 'kaiba/b'],
    ['b1', 'kaiba/n'],
    ['e2', 'kaiba/p'],
    ['e8', 'mai/k'],
    ['d8', 'mai/q'],
    ['h8', 'mai/r'],
    ['f8', 'mai/b'],
    ['g8', 'mai/n'],
    ['a7', 'mai/p'],
  ] as const) {
    await expect(pieceOn(page, square).locator('img')).toHaveAttribute(
      'src',
      new RegExp(`${file}\\.jpg$`),
    );
  }
  await expect(pieceOn(page, 'd8')).toHaveAttribute(
    'aria-label',
    "Black queen, Harpie's Pet Dragon, on d8",
  );
  await expect(playerArea(page, 'w').locator('.player__label')).toHaveText('Kaiba');
  await expect(playerArea(page, 'b').locator('.player__label')).toHaveText('Mai');

  await playerArea(page, 'b').locator('[data-action="player-menu"]').click();
  await page.locator('[data-action="resign"]').click();
  await page.locator('[data-action="confirm-resign"]').click();
  await expect(page.locator('.dialog--game-over')).toContainText('Kaiba wins');

  await page.locator('.dialog--game-over [data-action="export-pgn"]').click();
  await page.locator('.dialog--export [data-action="copy-pgn"]').click();
  await expect(page.locator('.dialog--export [data-action="copy-pgn"]')).toHaveText('Copied');
  const pgn = await page.evaluate(() => navigator.clipboard.readText());
  expect(pgn).toContain('[White "Kaiba"]');
  expect(pgn).toContain('[Black "Mai"]');
});

test('a mirror match adds the colour to the labels', async ({ page }) => {
  await chooseLocalDuellists(page, 'kaiba', 'kaiba');
  await startLocalGame(page);
  await expect(playerArea(page, 'w').locator('.player__label')).toHaveText('Kaiba (White)');
  await expect(playerArea(page, 'b').locator('.player__label')).toHaveText('Kaiba (Black)');
});

test('every duellist image is served from the site', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const base = document.querySelector('link[rel="icon"]')?.getAttribute('href') ?? '';
    const root = base.replace(/favicon\.svg$/, '');
    const roster = (await (await fetch(`${root}duellists/roster.json`)).json()) as {
      duellists: { avatar: string; pieces: Record<string, { file: string }> }[];
    };
    const files = roster.duellists.flatMap((d) => [
      d.avatar,
      ...Object.values(d.pieces).map((p) => p.file),
    ]);
    const sizes = await Promise.all(
      files.map(async (file) => {
        const blob = await (await fetch(`${root}duellists/${file}`)).blob();
        const bitmap = await createImageBitmap(blob);
        return `${bitmap.width}x${bitmap.height}`;
      }),
    );
    return { count: files.length, sizes: [...new Set(sizes)].sort() };
  });
  expect(result.count).toBe(18 * 7);
  expect(result.sizes).toEqual(['320x320', '96x96']);
});
