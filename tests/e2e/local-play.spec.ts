import { expect, test } from '@playwright/test';
import { clock, dialog, drag, pieceOn, square, startLocalGame, tap, tapMoves } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await startLocalGame(page, { orientation: 'Face-to-face' });
});

test('tapping a pawn shows its moves and tapping a target moves it', async ({ page }) => {
  await tap(page, 'e2');
  await expect(page.locator('.board__marker')).toHaveCount(2);
  await expect(square(page, 'e3').locator('.board__marker--dot')).toHaveCount(1);
  await tap(page, 'e4');
  await expect(pieceOn(page, 'e4')).toHaveAttribute('data-piece', 'wp');
  await expect(pieceOn(page, 'e2')).toHaveCount(0);
  await expect(square(page, 'e2')).toHaveClass(/board__square--last/);
  await expect(square(page, 'e4')).toHaveClass(/board__square--last/);
  await expect(page.locator('.board__marker')).toHaveCount(0);
});

test('dragging moves a knight; an illegal drop returns it', async ({ page }) => {
  await drag(page, 'g1', 'f3');
  await expect(pieceOn(page, 'f3')).toHaveAttribute('data-piece', 'wn');
  await expect(page.locator('.moves__san')).toHaveText(['Nf3']);

  await page.reload();
  await startLocalGame(page);
  await drag(page, 'b1', 'b3');
  await expect(pieceOn(page, 'b1')).toHaveAttribute('data-piece', 'wn');
  await expect(pieceOn(page, 'b3')).toHaveCount(0);
  await expect(page.locator('.moves__san')).toHaveCount(0);
});

test("Fool's Mate ends the game with Marik winning by checkmate", async ({ page }) => {
  await tapMoves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await expect(dialog(page)).toContainText('Marik wins');
  await expect(dialog(page)).toContainText('by checkmate');
  await expect(page.locator('.moves__san')).toHaveText(['f3', 'e5', 'g4', 'Qh4#']);
  await expect(square(page, 'e1')).toHaveClass(/board__square--check/);
});

test.describe('promotion', () => {
  test.beforeEach(async ({ page }) => {
    await page.evaluate(() => window.__mc?.loadPosition('8/P6k/8/8/8/8/8/K7 w - - 0 1'));
    await tap(page, 'a7');
    await tap(page, 'a8');
    await expect(page.locator('.promotion__option')).toHaveCount(4);
  });

  test('choosing a knight places a knight', async ({ page }) => {
    await page.locator('[data-promotion="n"]').click();
    await expect(pieceOn(page, 'a8')).toHaveAttribute('data-piece', 'wn');
    await expect(pieceOn(page, 'a7')).toHaveCount(0);
  });

  test('dismissing the picker leaves the pawn unmoved', async ({ page }) => {
    await page.locator('.overlay').click({ position: { x: 5, y: 5 } });
    await expect(page.locator('.promotion__option')).toHaveCount(0);
    await expect(pieceOn(page, 'a7')).toHaveAttribute('data-piece', 'wp');
    await expect(page.locator('.moves__san')).toHaveCount(0);
  });
});

test.describe('clocks', () => {
  test("no clock runs before White's first move", async ({ page }) => {
    await page.waitForTimeout(1500);
    await expect(clock(page, 'w')).toHaveText('10:00');
    await expect(clock(page, 'b')).toHaveText('10:00');
    await tapMoves(page, 'e2e4');
    await expect(clock(page, 'b')).toHaveClass(/player__clock--running/);
    await expect(clock(page, 'b')).not.toHaveText('10:00', { timeout: 3000 });
  });

  test('low time shows tenths in red', async ({ page }) => {
    await tapMoves(page, 'e2e4', 'e7e5');
    await page.evaluate(() => window.__mc?.setClock(12_000, 600_000));
    await expect(clock(page, 'w')).toHaveText(/^9\.\d$/, { timeout: 3000 });
    await expect(clock(page, 'w')).toHaveClass(/player__clock--low/);
  });

  test('a white flag ends the game with Marik winning on time', async ({ page }) => {
    await tapMoves(page, 'e2e4', 'e7e5');
    await page.evaluate(() => window.__mc?.setClock(1500, 600_000));
    await expect(dialog(page)).toContainText('Marik wins', { timeout: 4000 });
    await expect(dialog(page)).toContainText('on time');
    await expect(clock(page, 'w')).toHaveText('0.0');
  });
});

test('game over dialog offers View board, which leaves a banner', async ({ page }) => {
  await tapMoves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await dialog(page).locator('[data-action="view-board"]').click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator('.game-over-banner')).toContainText('Game over');
  await page.locator('.game-over-banner [data-action="rematch"]').click();
  await expect(page.locator('.moves__san')).toHaveCount(0);
  await expect(pieceOn(page, 'f2')).toHaveAttribute('data-piece', 'wp');
});

test.describe('small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('has no horizontal scroll and a full-width board', async ({ page }) => {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    const box = await page.locator('.board').boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(344);
  });
});
