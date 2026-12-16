import { expect, test } from './fixtures';
import { playerArea, startLocalGame, tapMoves } from './helpers';

const battle = (page: import('@playwright/test').Page) => page.locator('.game__board .battle');
const toggle = (page: import('@playwright/test').Page) =>
  page.locator('.actions [data-action="animations"]');

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('a capture plays the battle with both pieces, then clears', async ({ page }) => {
  await startLocalGame(page);
  await tapMoves(page, 'e2e4', 'd7d5', 'e4d5');
  await expect(battle(page)).toBeVisible();
  await expect(battle(page).locator('.battle__card--attacker .battle__name')).toHaveText('Kuriboh');
  await expect(battle(page).locator('.battle__card--defender .battle__name')).toHaveText('Ghoul');
  await expect(battle(page)).toHaveAttribute('aria-label', 'Kuriboh captures Ghoul');
  await expect(battle(page)).toHaveCount(0, { timeout: 2500 });
  // The move itself was never held up.
  await expect(page.locator('.moves__san')).toHaveText(['e4', 'd5', 'exd5']);
});

test('tapping the battle skips it', async ({ page }) => {
  await startLocalGame(page);
  await tapMoves(page, 'e2e4', 'd7d5', 'e4d5');
  await expect(battle(page)).toBeVisible();
  await battle(page).click();
  await expect(battle(page)).toHaveCount(0);
});

test('the toggle turns battles off, and the choice is remembered', async ({ page }) => {
  await startLocalGame(page);
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await toggle(page).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await tapMoves(page, 'e2e4', 'd7d5', 'e4d5');
  await expect(page.locator('.moves__san')).toHaveText(['e4', 'd5', 'exd5']);
  await expect(battle(page)).toHaveCount(0);

  await page.reload();
  await page.getByRole('button', { name: 'Resume game' }).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('no battle plays', async ({ page }) => {
    await startLocalGame(page);
    await tapMoves(page, 'e2e4', 'd7d5', 'e4d5');
    await expect(page.locator('.moves__san')).toHaveText(['e4', 'd5', 'exd5']);
    await expect(battle(page)).toHaveCount(0);
  });
});

test('pause sits beside each clock, and Black can undo from its menu', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await expect(page.locator('.actions [data-action="pause"]')).toHaveCount(0);
  for (const color of ['w', 'b'] as const) {
    await expect(playerArea(page, color).locator('[data-action="pause"]')).toBeVisible();
  }
  await tapMoves(page, 'e2e4');
  await playerArea(page, 'b').locator('[data-action="pause"]').click();
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume' }).click();

  await playerArea(page, 'b').locator('[data-action="player-menu"]').click();
  await page.locator('.dialog [data-action="undo"]').click();
  await expect(page.locator('.moves__san')).toHaveCount(0);
});
