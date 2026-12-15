import { expect, test } from './fixtures';
import { area, startComputerGame, startLocalGame, tapMoves, waitForSession } from './helpers';

const GAME_KEY = 'millennium-chess/v1/game';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('a reloaded game resumes paused with everything restored', async ({ page }) => {
  await startComputerGame(page, { rank: 'Pharaoh (3200)' });
  await tapMoves(page, 'e2e4');
  await expect(page.locator('.moves__san')).toHaveCount(2, { timeout: 5000 });
  await tapMoves(page, 'g1f3');
  await expect(page.locator('.moves__san')).toHaveCount(4, { timeout: 5000 });
  await page.locator('[data-action="flip"]').click();
  const before = await page.evaluate(() => {
    const state = window.__mc?.session?.state;
    return { sans: state?.history.map((m) => m.san), clock: state?.clock };
  });

  await page.reload();
  await expect(page.getByRole('button', { name: 'Resume game' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume game' }).click();
  await waitForSession(page);
  await expect(page.locator('.dialog--pause')).toBeVisible();

  const after = await page.evaluate(() => {
    const session = window.__mc?.session;
    const state = session?.state;
    return {
      sans: state?.history.map((m) => m.san),
      clock: state?.clock,
      paused: state?.paused,
      flipped: state?.flipped,
      config: session?.config,
    };
  });
  expect(after.sans).toEqual(before.sans);
  expect(after.paused).toBe(true);
  expect(after.flipped).toBe(true);
  expect(after.config).toMatchObject({ mode: 'computer', computer: { rank: 10, humanColor: 'w' } });
  expect(Math.abs((after.clock?.wMs ?? 0) - (before.clock?.wMs ?? 0))).toBeLessThan(200);
  expect(after.clock?.bMs).toBe(before.clock?.bMs);
  await expect(area(page, 'top').locator('.player__label')).toHaveText('You');
  await expect(page.locator('.moves__san')).toHaveCount(4);
});

for (const [label, corrupt] of [
  ['corrupt JSON', '{"schemaVersion":1,'],
  ['a newer schema version', 'v3'],
] as const) {
  test(`a save with ${label} is discarded`, async ({ page }) => {
    await startLocalGame(page);
    await tapMoves(page, 'e2e4');
    await page.evaluate(
      ([key, value]) => {
        const raw = localStorage.getItem(key) ?? '{}';
        const next =
          value === 'v3' ? JSON.stringify({ ...JSON.parse(raw), schemaVersion: 3 }) : value;
        localStorage.setItem(key, next);
      },
      [GAME_KEY, corrupt] as const,
    );
    // Reload without the pagehide save overwriting the corrupted value.
    await page.evaluate(() => window.__mc?.session?.dispose());
    await page.reload();
    await expect(page.getByRole('button', { name: 'Play a Friend' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Resume game' })).toHaveCount(0);
    expect(await page.evaluate((key) => localStorage.getItem(key), GAME_KEY)).toBeNull();
  });
}

test('starting a new game while one is saved asks first', async ({ page }) => {
  await startLocalGame(page);
  await tapMoves(page, 'e2e4');
  await page.locator('.actions [data-action="menu"]').click();
  await page.locator('[data-action="home"]').click();
  await expect(page.getByRole('button', { name: 'Resume game' })).toBeVisible();

  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  const confirm = page.locator('.dialog--abandon');
  await expect(confirm).toContainText('Abandon the current game?');
  await confirm.locator('[data-action="cancel"]').click();
  await expect(page.getByRole('button', { name: 'Resume game' })).toBeVisible();

  await page.getByRole('button', { name: 'Play a Friend' }).click();
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.locator('.dialog--abandon [data-action="abandon"]').click();
  await expect(page.locator('.moves__san')).toHaveCount(0);
});

test('a finished game is not resumable', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await expect(page.locator('.dialog--game-over')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Play a Friend' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume game' })).toHaveCount(0);
});

test('New game on Home abandons the saved game', async ({ page }) => {
  await startLocalGame(page);
  await tapMoves(page, 'e2e4');
  await page.reload();
  const abandon = page.getByRole('button', { name: 'New game', exact: true });
  await abandon.click();
  await page.locator('.dialog--abandon [data-action="cancel"]').click();
  await expect(page.getByRole('button', { name: 'Resume game' })).toBeVisible();

  await abandon.click();
  await page.locator('.dialog--abandon [data-action="abandon"]').click();
  await expect(page.getByRole('button', { name: 'Resume game' })).toHaveCount(0);
  await expect(abandon).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), GAME_KEY)).toBeNull();
});

test('a computer game that cannot resume can be abandoned', async ({ page }) => {
  await startComputerGame(page, { rank: 'Pharaoh (3200)' });
  await tapMoves(page, 'e2e4');
  await expect(page.locator('.moves__san')).toHaveCount(2, { timeout: 5000 });
  await page.reload();
  await page.waitForFunction(() => window.__mc !== undefined);
  await page.evaluate(() => window.__mc?.failEngine());
  await page.getByRole('button', { name: 'Resume game' }).click();
  const failed = page.locator('.dialog--engine-failed');
  await expect(failed).toBeVisible();
  await failed.locator('[data-action="abandon"]').click();
  await page.locator('.dialog--abandon [data-action="abandon"]').click();
  await expect(page.getByRole('button', { name: 'Resume game' })).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), GAME_KEY)).toBeNull();
});
