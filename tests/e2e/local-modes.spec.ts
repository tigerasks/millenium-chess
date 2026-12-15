import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  area,
  clock,
  dialog,
  pieceOn,
  playerArea,
  settle,
  startLocalGame,
  tap,
  tapMoves,
  waitForSession,
} from './helpers';

const ROTATED = 'matrix(-1, 0, 0, -1, 0, 0)';

async function transformOf(locator: Locator): Promise<string> {
  return locator.evaluate((el) => getComputedStyle(el).transform);
}

async function openPlayerMenu(page: Page, color: 'w' | 'b'): Promise<void> {
  await playerArea(page, color).locator('[data-action="player-menu"]').click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('setup choices start the game and are remembered', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face', timeControl: '3+2' });
  await expect(page.locator('.game')).toHaveAttribute('data-orientation', 'face-to-face');
  await expect(clock(page, 'w')).toHaveText('3:00');

  await page.reload();
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await expect(page.getByLabel('Face-to-face')).toBeChecked();
  await expect(page.locator('[data-time-control="3+2"]')).toHaveAttribute('aria-pressed', 'true');
});

test('custom time control inputs clamp on blur', async ({ page }) => {
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await page.locator('[data-time-control="custom"]').click();
  const minutes = page.getByLabel('Minutes');
  const increment = page.getByLabel('Increment (s)');
  await minutes.fill('500');
  await minutes.blur();
  await expect(minutes).toHaveValue('180');
  await increment.fill('-3');
  await increment.blur();
  await expect(increment).toHaveValue('0');
});

test('increment is added after a move', async ({ page }) => {
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await page.locator('[data-time-control="custom"]').click();
  await page.getByLabel('Minutes').fill('1');
  await page.getByLabel('Increment (s)').fill('2');
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await waitForSession(page);
  await tapMoves(page, 'e2e4');
  await expect(clock(page, 'w')).toHaveText('1:02');
});

test.describe('pass-and-play', () => {
  test('the board turns to face Black after 1. e4', async ({ page }) => {
    await startLocalGame(page, { orientation: 'Pass-and-play' });
    await tapMoves(page, 'e2e4');
    await expect(page.locator('.board')).toHaveClass(/board--turned/);
    const black = await pieceOn(page, 'e7').boundingBox();
    const white = await pieceOn(page, 'e4').boundingBox();
    expect(black && white && black.y > white.y).toBe(true);
    // Counter-rotated, so Black's pieces are upright on screen.
    const blackRotate = await pieceOn(page, 'e7')
      .locator('.token__body')
      .evaluate((el) => getComputedStyle(el).rotate);
    expect(blackRotate).toBe('180deg');
    await expect(area(page, 'bottom').locator('.player__label')).toHaveText('Marik');
    await expect(area(page, 'top').locator('.player__label')).toHaveText('Yami Yugi');
  });

  test('the turn is instant with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await startLocalGame(page, { orientation: 'Pass-and-play' });
    await tap(page, 'e2');
    await tap(page, 'e4');
    await expect
      .poll(() => transformOf(page.locator('.board')), { timeout: 150, intervals: [10] })
      .toBe(ROTATED);
  });
});

test.describe('face-to-face', () => {
  test.beforeEach(async ({ page }) => {
    await startLocalGame(page, { orientation: 'Face-to-face' });
  });

  test('the board stays put while all pieces turn to face the player to move', async ({ page }) => {
    const rotation = (square: string) =>
      expect.poll(() =>
        pieceOn(page, square)
          .locator('.token__body')
          .evaluate((el) => getComputedStyle(el).rotate),
      );
    await rotation('e2').toBe('none');
    await rotation('e7').toBe('none');

    await tapMoves(page, 'e2e4');
    await expect(page.locator('.board')).not.toHaveClass(/board--turned/);
    await rotation('e4').toBe('180deg');
    await rotation('e7').toBe('180deg');
    expect(await transformOf(area(page, 'top'))).toBe(ROTATED);
    await expect(area(page, 'top')).toHaveAttribute('data-color', 'b');

    await tapMoves(page, 'e7e5');
    await rotation('e4').toBe('none');
    await rotation('e5').toBe('none');
    expect(await transformOf(page.locator('.board'))).toBe('none');
  });

  test('pieces turn instantly with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await tap(page, 'e2');
    await tap(page, 'e4');
    await expect
      .poll(
        () =>
          pieceOn(page, 'e4')
            .locator('.token__body')
            .evaluate((el) => getComputedStyle(el).rotate),
        { timeout: 150, intervals: [10] },
      )
      .toBe('180deg');
  });

  test("Black's promotion picker appears rotated on the top half", async ({ page }) => {
    await page.evaluate(() => window.__mc?.loadPosition('8/8/8/8/8/7K/p7/7k b - - 0 1'));
    await settle(page);
    await tap(page, 'a2');
    await tap(page, 'a1');
    const picker = page.locator('.dialog--promotion');
    await expect(picker).toBeVisible();
    expect(await transformOf(picker)).toBe(ROTATED);
    const box = await picker.boundingBox();
    const viewport = page.viewportSize();
    expect(box && viewport && box.y + box.height / 2 < viewport.height / 2).toBe(true);
  });

  test('Black resigns from its own menu', async ({ page }) => {
    await openPlayerMenu(page, 'b');
    await page.locator('[data-action="resign"]').click();
    await page.locator('[data-action="confirm-resign"]').click();
    await expect(page.locator('.dialog--game-over')).toContainText('Yugi wins');
    await expect(page.locator('.dialog--game-over')).toContainText('by resignation');
  });

  test('draw offers can be declined, blocked, then accepted', async ({ page }) => {
    const black = playerArea(page, 'b');
    await openPlayerMenu(page, 'w');
    await page.locator('[data-action="offer-draw"]').click();
    await expect(black.locator('[data-action="accept-draw"]')).toBeVisible();
    await black.locator('[data-action="decline-draw"]').click();
    await expect(black.locator('[data-action="accept-draw"]')).toHaveCount(0);

    await openPlayerMenu(page, 'w');
    await expect(page.locator('[data-action="offer-draw"]')).toBeDisabled();
    await page.locator('.overlay').click({ position: { x: 5, y: 5 } });

    await tapMoves(page, 'e2e4');
    await openPlayerMenu(page, 'w');
    await page.locator('[data-action="offer-draw"]').click();
    await black.locator('[data-action="accept-draw"]').click();
    await expect(dialog(page)).toContainText('Draw');
    await expect(dialog(page)).toContainText('by agreement');
  });

  test('a draw offer is withdrawn when the opponent moves', async ({ page }) => {
    await tapMoves(page, 'e2e4');
    await openPlayerMenu(page, 'w');
    await page.locator('[data-action="offer-draw"]').click();
    await expect(playerArea(page, 'b').locator('[data-action="accept-draw"]')).toBeVisible();
    await tapMoves(page, 'e7e5');
    await expect(playerArea(page, 'b').locator('[data-action="accept-draw"]')).toHaveCount(0);
  });

  test('game over offers Rematch, New game, Export PGN and View board', async ({ page }) => {
    await tapMoves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
    const over = page.locator('.dialog--game-over');
    await expect(over.locator('[data-action="rematch"]')).toBeEnabled();
    await expect(over.locator('[data-action="new-game"]')).toBeEnabled();
    await expect(over.locator('[data-action="export-pgn"]')).toBeEnabled();
    await expect(over.locator('[data-action="view-board"]')).toBeEnabled();
    // Shared overlays show their text both ways up in face-to-face mode.
    await expect(over.locator('.dialog__title')).toHaveCount(2);
    await over.locator('[data-action="rematch"]').click();
    await expect(page.locator('.game')).toHaveAttribute('data-orientation', 'face-to-face');
    await expect(page.locator('.moves__san')).toHaveCount(0);
    await expect(clock(page, 'w')).toHaveText('10:00');
  });
});
