import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { clock, startComputerGame, startLocalGame, tapMoves } from './helpers';

async function sessionState(page: Page) {
  return page.evaluate(() => {
    const state = window.__mc?.session?.state;
    if (!state) throw new Error('no session');
    return {
      plies: state.history.length,
      turn: state.turn,
      running: state.runningClock,
      clock: state.clock,
      paused: state.paused,
    };
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test.describe('undo vs computer', () => {
  test.beforeEach(async ({ page }) => {
    await startComputerGame(page, { rank: 'Pharaoh (3200)' });
  });

  test('undo after the reply returns to the start position', async ({ page }) => {
    const undo = page.locator('.actions [data-action="undo"]');
    await expect(undo).toBeDisabled();
    await tapMoves(page, 'e2e4');
    await expect(page.locator('.moves__san')).toHaveCount(2, { timeout: 5000 });
    await undo.click();
    await expect(page.locator('.moves__san')).toHaveCount(0);
    const state = await sessionState(page);
    expect(state).toMatchObject({ plies: 0, turn: 'w', running: null });
    await expect(clock(page, 'w')).toHaveText('10:00');
    await expect(undo).toBeDisabled();
  });

  test('undo while the computer thinks takes back only the human move', async ({ page }) => {
    await tapMoves(page, 'e2e4');
    await expect(page.locator('.moves__san')).toHaveCount(2, { timeout: 5000 });
    await tapMoves(page, 'g1f3');
    await page.locator('.actions [data-action="undo"]').click();
    await expect(page.locator('.moves__san')).toHaveCount(2);
    await page.waitForTimeout(2500);
    await expect(page.locator('.moves__san')).toHaveCount(2);
    expect(await sessionState(page)).toMatchObject({ plies: 2, turn: 'w', running: 'w' });
  });
});

test('local undo takes back one move and restores clocks', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'e2e4');
  await page.waitForTimeout(1200);
  await tapMoves(page, 'e7e5');
  await page.waitForTimeout(1200);
  await page.locator('.actions [data-action="undo"]').click();
  const state = await sessionState(page);
  expect(state.plies).toBe(1);
  expect(state.turn).toBe('b');
  expect(state.clock.wMs).toBe(600_000);
  expect(Math.abs(state.clock.bMs - 600_000)).toBeLessThan(100);
});

test('undo is disabled after the game ends', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await page.locator('[data-action="view-board"]').click();
  await expect(page.locator('.game-over-banner')).toBeVisible();
  expect(await page.evaluate(() => window.__mc?.session?.canUndo())).toBe(false);
});

test('pause hides the board and freezes the clocks', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'e2e4');
  await page.locator('.player__clock-controls [data-action="pause"]').first().click();
  await expect(page.locator('.dialog--pause')).toBeVisible();
  await expect(page.locator('.board')).toBeHidden();
  const before = (await sessionState(page)).clock;
  const shown = await clock(page, 'b').textContent();
  await page.waitForTimeout(2000);
  expect((await sessionState(page)).clock).toEqual(before);
  await expect(clock(page, 'b')).toHaveText(shown ?? '');
  await page.locator('[data-action="resume"]').click();
  await expect(page.locator('.board')).toBeVisible();
  await expect(clock(page, 'b')).toHaveClass(/player__clock--running/);
});

test('hiding the page pauses the game', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'e2e4');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.dialog--pause')).toBeVisible();
  expect((await sessionState(page)).paused).toBe(true);
});
