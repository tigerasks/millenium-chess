import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { startComputerGame, startLocalGame, tapMoves } from './helpers';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test.beforeEach(async ({ page }) => {
  // Desktop Chromium without file sharing: export falls back to a download.
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'canShare', {
      value: undefined,
      configurable: true,
    });
  });
  await page.goto('./');
});

test('export downloads the PGN and Copy PGN copies the same text', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  await page.locator('.dialog--game-over [data-action="export-pgn"]').click();
  const exportDialog = page.locator('.dialog--export');
  await expect(exportDialog.locator('[data-action="save-pgn"]')).toHaveText('Download');

  const downloadPromise = page.waitForEvent('download');
  await exportDialog.locator('[data-action="save-pgn"]').click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^millennium-chess-\d{8}-\d{4}\.pgn$/);
  const path = await download.path();
  const pgn = await readFile(path, 'utf8');
  expect(pgn).toContain('[Event "Millennium Chess"]');
  expect(pgn).toContain('[White "Yugi"]');
  expect(pgn).toContain('[Termination "normal"]');
  expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1');

  await exportDialog.locator('[data-action="copy-pgn"]').click();
  await expect(exportDialog.locator('[data-action="copy-pgn"]')).toHaveText('Copied');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(pgn);
});

test('an in-progress export vs Computer names the players', async ({ page }) => {
  await startComputerGame(page, { colour: 'Marik (Black)' });
  await expect(page.locator('.moves__san')).toHaveCount(1, { timeout: 5000 });
  await page.locator('.actions [data-action="menu"]').click();
  await page.locator('[data-action="export-pgn"]').click();
  await page.locator('.dialog--export [data-action="copy-pgn"]').click();
  await expect(page.locator('.dialog--export [data-action="copy-pgn"]')).toHaveText('Copied');
  const pgn = await page.evaluate(() => navigator.clipboard.readText());
  expect(pgn).toContain('[White "Computer (Duelist 900)"]');
  expect(pgn).toContain('[Black "Player"]');
  expect(pgn).toContain('[Result "*"]');
  expect(pgn).toContain('[Termination "unterminated"]');
  expect(pgn).toContain(`[Site "${new URL(page.url()).origin}/"]`);
});

test('the mute choice survives a reload', async ({ page }) => {
  await startLocalGame(page);
  const sound = page.locator('.actions [data-action="sound"]');
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await startLocalGame(page);
  await expect(page.locator('.actions [data-action="sound"]')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});
