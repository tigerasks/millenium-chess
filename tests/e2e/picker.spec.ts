import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { playerArea, pressPlay } from './helpers';

const ORDER = [
  'Random',
  'Yami Yugi',
  'Kaiba',
  'Jonouchi',
  'Marik',
  'Yami Bakura',
  'Mai',
  'Pegasus',
  'Anzu',
  'Ishizu',
  'Mokuba',
  'Sugoroku',
  'Odion',
  'Weevil',
  'Rex Raptor',
  'Bandit Keith',
  'Mako Tsunami',
  'Bonz',
  'Espa Roba',
];

function picker(page: Page, index: number): Locator {
  return page.locator('.duellist-picker').nth(index);
}

function shown(p: Locator): Locator {
  return p.locator('.duellist-picker__name');
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('both setup screens default to Yami Yugi vs Marik', async ({ page }) => {
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await expect(picker(page, 0).locator('legend')).toHaveText('You play as');
  await expect(picker(page, 1).locator('legend')).toHaveText('Opponent');
  await expect(shown(picker(page, 0))).toHaveText('Yami Yugi');
  await expect(shown(picker(page, 1))).toHaveText('Marik');
  await expect(picker(page, 0).locator('img')).toHaveAttribute('src', /yami-yugi\/avatar\.jpg$/);
  for (const label of ['White', 'Random', 'Black']) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }

  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await expect(picker(page, 0).locator('legend')).toHaveText('White');
  await expect(picker(page, 1).locator('legend')).toHaveText('Black');
  await expect(shown(picker(page, 0))).toHaveText('Yami Yugi');
  await expect(shown(picker(page, 1))).toHaveText('Marik');
});

test('arrows, keys and swipes step through every option, wrapping', async ({ page }) => {
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  const white = picker(page, 0);
  const seen: string[] = [];
  await white.locator('[data-action="duellist-prev"]').click();
  await expect(shown(white)).toHaveText('Random');
  for (let i = 0; i < ORDER.length; i++) {
    seen.push((await shown(white).textContent()) ?? '');
    await white.locator('[data-action="duellist-next"]').click();
  }
  expect(seen).toEqual(ORDER);
  await expect(shown(white)).toHaveText('Random');
  await white.locator('[data-action="duellist-prev"]').click();
  await expect(shown(white)).toHaveText('Espa Roba');

  await white.locator('.duellist-picker__current').focus();
  await page.keyboard.press('ArrowRight');
  await expect(shown(white)).toHaveText('Random');
  await page.keyboard.press('ArrowRight');
  await expect(shown(white)).toHaveText('Yami Yugi');

  const box = await white.locator('.duellist-picker__current').boundingBox();
  if (!box) throw new Error('picker not visible');
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2 + 40, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 40, y, { steps: 5 });
  await page.mouse.up();
  await expect(shown(white)).toHaveText('Kaiba');
  await expect(page.locator('.dialog--duellists')).toHaveCount(0);
});

test('the grid lists every option and picks one directly', async ({ page }) => {
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  const black = picker(page, 1);
  await black.locator('.duellist-picker__current').click();
  const grid = page.locator('.dialog--duellists');
  await expect(grid.locator('.duellist-grid__name')).toHaveText(ORDER);
  await expect(grid.locator('[aria-pressed="true"]')).toHaveText('Marik');
  for (const box of await grid
    .locator('.duellist-grid__option')
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  await grid.locator('[data-duellist="mai"]').click();
  await expect(grid).toHaveCount(0);
  await expect(shown(black)).toHaveText('Mai');

  await black.locator('.duellist-picker__current').click();
  await page.locator('.overlay').click({ position: { x: 3, y: 3 } });
  await expect(page.locator('.dialog--duellists')).toHaveCount(0);
  await expect(shown(black)).toHaveText('Mai');
});

test('choices are remembered and used for the game', async ({ page }) => {
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await picker(page, 0).locator('[data-action="duellist-next"]').click();
  await expect(shown(picker(page, 0))).toHaveText('Kaiba');
  await pressPlay(page);
  await expect(playerArea(page, 'w').locator('.player__label')).toHaveText('Kaiba');
  await page.reload();
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await expect(shown(picker(page, 0))).toHaveText('Kaiba');
});

test('Random on both sides draws two different duellists, again on Rematch', async ({ page }) => {
  await page.waitForFunction(() => window.__mc !== undefined);
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  for (const i of [0, 1]) {
    await picker(page, i).locator('.duellist-picker__current').click();
    await page.locator('.dialog--duellists [data-duellist="random"]').click();
  }
  await page.evaluate(() => window.__mc?.setRandomSeed(42));
  await pressPlay(page);
  const labels = async (): Promise<string[]> =>
    Promise.all(
      (['w', 'b'] as const).map(
        async (c) => (await playerArea(page, c).locator('.player__label').textContent()) ?? '',
      ),
    );
  const first = await labels();
  expect(first[0]).not.toBe(first[1]);
  expect(ORDER).toEqual(expect.arrayContaining(first));
  const duellists = await page.evaluate(() => window.__mc?.session?.config.duellistChoices);
  expect(duellists).toEqual({ w: 'random', b: 'random' });

  await playerArea(page, 'b').locator('[data-action="player-menu"]').click();
  await page.locator('[data-action="resign"]').click();
  await page.locator('[data-action="confirm-resign"]').click();
  await page.locator('.dialog--game-over [data-action="rematch"]').click();
  const second = await labels();
  expect(second[0]).not.toBe(second[1]);
});

test.describe('small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('the pickers fit without horizontal scrolling', async ({ page }) => {
    await page.getByRole('button', { name: 'Play vs Computer' }).click();
    await expect(picker(page, 1)).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    for (const target of await page
      .locator('.duellist-picker button')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
      expect(target.width).toBeGreaterThanOrEqual(44);
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test('stepping is instant with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await picker(page, 0).locator('[data-action="duellist-next"]').click();
  const animation = await picker(page, 0)
    .locator('.duellist-picker__card')
    .evaluate((el) => getComputedStyle(el).animationName);
  expect(animation).toBe('none');
});
