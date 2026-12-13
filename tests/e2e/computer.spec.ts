import { expect, test } from '@playwright/test';
import { area, clock, pieceOn, startComputerGame, startLocalGame, tapMoves } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('setup lists ten ranks with Duelist and Yugi pre-selected', async ({ page }) => {
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  const ranks = page.locator('.choices--ranks .choice__label');
  await expect(ranks).toHaveText([
    'Hobbyist (100)',
    'Ghoul (400)',
    'Rare Hunter (600)',
    'Duelist (900)',
    'Finalist (1200)',
    'Tomb Keeper (1600)',
    'Millennium Bearer (2000)',
    'High Priest (2400)',
    'King of Games (2800)',
    'Pharaoh (3200)',
  ]);
  await expect(page.getByLabel('Duelist (900)')).toBeChecked();
  await expect(page.getByLabel('Yugi (White)')).toBeChecked();
});

test('Hobbyist replies to 1. e4 with its clock running', async ({ page }) => {
  await startComputerGame(page, { rank: 'Hobbyist (100)' });
  await expect(area(page, 'bottom').locator('.player__label')).toHaveText('You');
  await expect(area(page, 'top').locator('.player__label')).toHaveText('Marik · Hobbyist (100)');
  await tapMoves(page, 'e2e4');
  await expect(page.locator('.moves__san')).toHaveCount(2, { timeout: 5000 });
  await expect(clock(page, 'b')).not.toHaveText('10:00');
  await expect(clock(page, 'w')).toHaveClass(/player__clock--running/);
});

test('playing Marik puts Black at the bottom and the computer moves first', async ({ page }) => {
  await startComputerGame(page, { rank: 'Hobbyist (100)', colour: 'Marik (Black)' });
  await expect(page.locator('.board')).toHaveClass(/board--turned/);
  await expect(area(page, 'bottom')).toHaveAttribute('data-color', 'b');
  await expect(area(page, 'top').locator('.player__label')).toHaveText(
    'Yami Yugi · Hobbyist (100)',
  );
  await expect(page.locator('.moves__san')).toHaveCount(1, { timeout: 5000 });
  await expect(clock(page, 'w')).toHaveText('10:00');
});

test('Random colour produces both colours across seeds', async ({ page }) => {
  await startComputerGame(page, { colour: 'Random', seed: 1 });
  await expect(area(page, 'bottom')).toHaveAttribute('data-color', 'b');
  await page.reload();
  await startComputerGame(page, { colour: 'Random', seed: 7 });
  await expect(area(page, 'bottom')).toHaveAttribute('data-color', 'w');
});

test('Flip turns the board while pieces stay upright', async ({ page }) => {
  await startComputerGame(page);
  const board = page.locator('.board');
  await expect(board).not.toHaveClass(/board--turned/);
  await page.locator('[data-action="flip"]').click();
  await expect(board).toHaveClass(/board--turned/);
  await expect(area(page, 'bottom')).toHaveAttribute('data-color', 'b');
  await expect
    .poll(() =>
      pieceOn(page, 'e2')
        .locator('.token__body')
        .evaluate((el) => getComputedStyle(el).rotate),
    )
    .toBe('180deg');
});

test('there is no Flip button in local games', async ({ page }) => {
  await startLocalGame(page);
  await expect(page.locator('.actions [data-action="menu"]')).toBeVisible();
  await expect(page.locator('[data-action="flip"]')).toHaveCount(0);
});

test('Pharaoh replies within its cap plus a second', async ({ page }) => {
  await startComputerGame(page, { rank: 'Pharaoh (3200)' });
  await tapMoves(page, 'e2e4');
  const started = Date.now();
  await expect(page.locator('.moves__san')).toHaveCount(2, { timeout: 3000 });
  expect(Date.now() - started).toBeLessThan(3000);
});

test('the game ends cleanly when the human resigns', async ({ page }) => {
  await startComputerGame(page, { rank: 'Hobbyist (100)' });
  await page.locator('.actions [data-action="menu"]').click();
  await page.locator('[data-action="resign"]').click();
  await page.locator('[data-action="confirm-resign"]').click();
  await expect(page.locator('.dialog--game-over')).toContainText('You lose');
  await expect(page.locator('.dialog--game-over')).toContainText('by resignation');
});

test('an engine that fails to load offers local play instead', async ({ page }) => {
  await page.waitForFunction(() => window.__mc !== undefined);
  await page.evaluate(() => window.__mc?.failEngine());
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  const message = page.locator('.dialog--engine-failed');
  await expect(message).toContainText("The computer opponent couldn't load on this device.");
  await message.locator('[data-action="play-friend"]').click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await tapMoves(page, 'e2e4');
  await expect(page.locator('.moves__san')).toHaveText(['e4']);
});
