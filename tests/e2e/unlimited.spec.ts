import { expect, test } from './fixtures';
import { clock, startLocalGame, tapMoves, waitForSession } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('an unlimited game shows no clock and survives a reload', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face', timeControl: 'unlimited' });
  await expect(clock(page, 'w')).toHaveText('∞');
  await expect(clock(page, 'b')).toHaveText('∞');
  await tapMoves(page, 'e2e4');
  await page.waitForTimeout(1500);
  await expect(clock(page, 'b')).toHaveText('∞');
  await expect(clock(page, 'b')).not.toHaveClass(/player__clock--running/);

  await page.locator('.player__clock-controls [data-action="pause"]').first().click();
  await page.locator('[data-action="resume"]').click();
  await page.locator('.actions [data-action="undo"]').click();
  await expect(page.locator('.moves__san')).toHaveCount(0);
  await tapMoves(page, 'd2d4');

  await page.reload();
  await page.getByRole('button', { name: 'Resume game' }).click();
  await waitForSession(page);
  await expect(clock(page, 'w')).toHaveText('∞');
  await expect(page.locator('.moves__san')).toHaveText(['d4']);

  await page.reload();
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await expect(page.locator('[data-time-control="unlimited"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByLabel('Minutes')).toBeHidden();
});
