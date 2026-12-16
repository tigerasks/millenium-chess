import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startLocalGame, tapMoves } from './helpers';

const portrait = (page: Page, color: 'w' | 'b') => page.locator(`.overlay .portrait--${color}`);
const image = (page: Page, color: 'w' | 'b') => portrait(page, color).locator('img');
const dialog = (page: Page) => page.locator('.dialog--game-over');

async function foolsMate(page: Page): Promise<void> {
  await tapMoves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await expect(dialog(page)).toBeVisible();
}

async function stalemate(page: Page): Promise<void> {
  // Black to move has no legal move: a draw.
  await page.evaluate(() => window.__mc?.loadPosition('7k/5Q2/6K1/8/8/8/8/8 w - - 0 1'));
  await tapMoves(page, 'g6h6');
  await expect(dialog(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('the winner is happy and the loser upset', async ({ page }) => {
  await startLocalGame(page);
  await foolsMate(page);
  await expect(image(page, 'b')).toHaveAttribute('src', /duellists\/marik\/happy\.png$/);
  await expect(image(page, 'w')).toHaveAttribute('src', /duellists\/yami-yugi\/upset\.png$/);
  await expect(portrait(page, 'w')).toContainText('Yami Yugi');
  await expect(portrait(page, 'b')).toContainText('Marik');
  for (const color of ['w', 'b'] as const) {
    await expect(image(page, color)).toHaveJSProperty('complete', true);
    expect(await image(page, color).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(
      192,
    );
  }
});

test('after a draw both are upset', async ({ page }) => {
  await startLocalGame(page);
  await stalemate(page);
  await expect(dialog(page)).toContainText('Draw');
  await expect(image(page, 'w')).toHaveAttribute('src', /upset\.png$/);
  await expect(image(page, 'b')).toHaveAttribute('src', /upset\.png$/);
});

async function box(locator: import('@playwright/test').Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('not visible');
  return found;
}

async function boxes(page: Page) {
  return {
    w: await box(portrait(page, 'w')),
    b: await box(portrait(page, 'b')),
    d: await box(dialog(page)),
  };
}

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('both portraits sit above the dialog, and everything fits', async ({ page }) => {
    await startLocalGame(page);
    await foolsMate(page);
    const { w, b, d } = await boxes(page);
    expect(w.y + w.height).toBeLessThanOrEqual(d.y);
    expect(b.y + b.height).toBeLessThanOrEqual(d.y);
    expect(w.x).toBeLessThan(b.x);
    expect(d.y + d.height).toBeLessThanOrEqual(640);
    await expect(dialog(page).locator('[data-action="rematch"]')).toBeInViewport();
  });

  test('face-to-face, each portrait is on its own side', async ({ page }) => {
    await startLocalGame(page, { orientation: 'Face-to-face' });
    await foolsMate(page);
    const { w, b, d } = await boxes(page);
    expect(b.y + b.height).toBeLessThanOrEqual(d.y);
    expect(w.y).toBeGreaterThanOrEqual(d.y + d.height);
    expect(await portrait(page, 'b').evaluate((el) => getComputedStyle(el).transform)).not.toBe(
      'none',
    );
    expect(w.y + w.height).toBeLessThanOrEqual(640);
  });
});

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test('the portraits flank the dialog', async ({ page }) => {
    await startLocalGame(page);
    await foolsMate(page);
    const { w, b, d } = await boxes(page);
    expect(w.x + w.width).toBeLessThanOrEqual(d.x);
    expect(b.x).toBeGreaterThanOrEqual(d.x + d.width);
  });
});
