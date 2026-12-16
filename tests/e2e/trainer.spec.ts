import { expect, test } from './fixtures';
import { startComputerGame, startLocalGame, tap, tapMoves } from './helpers';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

const panel = (page: import('@playwright/test').Page) => page.locator('.opening');

test('the trainer is off by default and loads the book only when turned on', async ({ page }) => {
  const bookRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('openings/book.json')) bookRequests.push(r.url());
  });
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'e2e4');
  await expect(panel(page)).toHaveCount(0);
  expect(bookRequests).toEqual([]);
  const toggle = page.locator('.actions [data-action="trainer"]');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(panel(page).locator('.opening__name')).toHaveText("King's Pawn Game");
  await expect(panel(page).locator('.opening__body')).toContainText('1. e4:');
  await expect(panel(page).locator('.opening__body')).not.toContainText('A book move in');
  expect(bookRequests).toHaveLength(1);
});

test('it follows the game, leaves the book, undoes, and is remembered', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await page.locator('.actions [data-action="trainer"]').click();
  await expect(panel(page).locator('.opening__body')).toContainText('White chooses an opening');

  await tapMoves(page, 'e2e4', 'c7c5');
  await expect(panel(page).locator('.opening__eco')).toContainText('B20');
  await expect(panel(page).locator('.opening__name')).toHaveText('Sicilian Defense');

  await tapMoves(page, 'f1d3');
  await expect(panel(page).locator('.opening__name')).toHaveText('Out of book');
  await expect(panel(page).locator('.opening__body')).toContainText('Left the book with 2. Bd3');

  await page.locator('.actions [data-action="undo"]').click();
  await expect(panel(page).locator('.opening__name')).toHaveText('Sicilian Defense');

  await page.reload();
  await startLocalGame(page);
  await expect(panel(page)).toBeVisible();
  await expect(page.locator('.actions [data-action="trainer"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('book moves stay hidden until revealed, then close after the next move', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await page.locator('.actions [data-action="trainer"]').click();
  await tapMoves(page, 'e2e4');
  const button = panel(page).locator('[data-action="book-moves"]');
  await expect(button).toHaveText(/^Book moves \(\d+\)$/);
  await expect(page.locator('.book-moves')).toHaveCount(0);
  await expect(panel(page)).not.toContainText('c5');

  await button.click();
  const list = page.locator('.dialog--book-moves');
  await expect(list.locator('[data-san="c5"]')).toBeVisible();
  await expect(list.locator('.book-moves__item').first()).toHaveAttribute('data-san', /./);
  // Display-only: tapping a listed move plays nothing.
  await list.locator('[data-san="c5"]').click();
  expect(await page.evaluate(() => window.__mc?.session?.state.history.length)).toBe(1);
  await list.locator('[data-action="close"]').click();

  await button.click();
  await expect(list).toBeVisible();
  await page.evaluate(() => window.__mc?.session?.submitHumanMove('c7c5'));
  await expect(list).toHaveCount(0);
});

test('face-to-face turns the panel toward the player to move', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await page.locator('.actions [data-action="trainer"]').click();
  await tapMoves(page, 'e2e4');
  await expect
    .poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform))
    .toBe('matrix(-1, 0, 0, -1, 0, 0)');
  await panel(page).locator('[data-action="book-moves"]').click();
  await expect(page.locator('.overlay--top .dialog--book-moves')).toBeVisible();
  await page.locator('.dialog--book-moves [data-action="close"]').click();
  await tapMoves(page, 'e7e5');
  await expect
    .poll(() => panel(page).evaluate((el) => getComputedStyle(el).transform))
    .toBe('none');
});

test("the computer's replies are explained too", async ({ page }) => {
  await startComputerGame(page, { rank: 'Pharaoh (3200)' });
  await page.locator('.actions [data-action="trainer"]').click();
  await tap(page, 'e2');
  await tap(page, 'e4');
  await expect(page.locator('.moves__san')).toHaveCount(2, { timeout: 5000 });
  await expect(panel(page).locator('.opening__body')).toContainText('1…');
});

test('PGN exports name the opening even with the trainer off', async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await tapMoves(page, 'e2e4', 'c7c5');
  await page.locator('.actions [data-action="menu"]').click();
  await page.locator('[data-action="export-pgn"]').click();
  await page.waitForResponse((r) => r.url().includes('openings/book.json'));
  await page.locator('.dialog--export [data-action="copy-pgn"]').click();
  await expect(page.locator('.dialog--export [data-action="copy-pgn"]')).toHaveText('Copied');
  const pgn = await page.evaluate(() => navigator.clipboard.readText());
  expect(pgn).toContain('[ECO "B20"]');
  expect(pgn).toContain('[Opening "Sicilian Defense"]');
  await expect(panel(page)).toHaveCount(0);
});

test.describe('small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('the trainer fits with a board of at least 300 px', async ({ page }) => {
    await startLocalGame(page, { orientation: 'Face-to-face' });
    await page.locator('.actions [data-action="trainer"]').click();
    await tapMoves(page, 'e2e4');
    await expect(panel(page)).toBeVisible();
    const box = await page.locator('.board').boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(300);
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      actionsBottom: document.querySelector('.actions')?.getBoundingClientRect().bottom ?? 0,
    }));
    expect(layout.overflow).toBe(false);
    expect(layout.actionsBottom).toBeLessThanOrEqual(641);
    for (const target of await page
      .locator('.opening button:not([hidden]), .actions [data-action="trainer"]')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
      expect(target.height).toBeGreaterThanOrEqual(44);
    }
  });
});

test("the Najdorf's 5...a6 shows its own note, and book moves have notes", async ({ page }) => {
  await startLocalGame(page, { orientation: 'Face-to-face' });
  await page.locator('.actions [data-action="trainer"]').click();
  await page.evaluate(() => {
    const moves = ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4', 'g8f6', 'b1c3', 'a7a6'];
    for (const move of moves) window.__mc?.session?.submitHumanMove(move);
  });
  await expect(panel(page).locator('.opening__eco')).toContainText('B90');
  await expect(panel(page).locator('.opening__name')).toHaveText(
    'Sicilian Defense: Najdorf Variation',
  );
  const body = panel(page).locator('.opening__body');
  await expect(body).toContainText('5\u2026a6:');
  await expect(body).not.toContainText('A book move in');

  await panel(page).locator('[data-action="opening-details"]').click();
  await expect(page.locator('.dialog--opening')).toContainText('About this opening');
  await page.locator('.dialog--opening [data-action="close"]').click();

  await panel(page).locator('[data-action="book-moves"]').click();
  await expect(page.locator('.dialog--book-moves .book-moves__note').first()).not.toHaveText(
    'No note yet.',
  );
  await expect(page.locator('.dialog--book-moves')).not.toContainText('No note yet.');
});

test.describe('browsing explanations', () => {
  const prev = (page: import('@playwright/test').Page) =>
    panel(page).locator('[data-action="explanation-prev"]');
  const next = (page: import('@playwright/test').Page) =>
    panel(page).locator('[data-action="explanation-next"]');
  const body = (page: import('@playwright/test').Page) => panel(page).locator('.opening__body');

  test.beforeEach(async ({ page }) => {
    await startLocalGame(page, { orientation: 'Face-to-face' });
    await page.locator('.actions [data-action="trainer"]').click();
    await expect(body(page)).toContainText('White chooses an opening');
  });

  test('arrows step through the moves played, disabled at the ends', async ({ page }) => {
    await expect(prev(page)).toBeDisabled();
    await expect(next(page)).toBeDisabled();
    await tapMoves(page, 'e2e4', 'c7c5');
    await expect(body(page)).toContainText('1…c5:');
    await expect(next(page)).toBeDisabled();

    await prev(page).click();
    await expect(body(page)).toContainText('1. e4:');
    await expect(next(page)).toBeEnabled();
    await prev(page).click();
    await expect(body(page)).toContainText('White chooses an opening');
    await expect(prev(page)).toBeDisabled();

    await next(page).click();
    await next(page).click();
    await expect(body(page)).toContainText('1…c5:');
    await expect(next(page)).toBeDisabled();
    // The board and move list never left the current position.
    await expect(page.locator('.moves__san')).toHaveText(['e4', 'c5']);
  });

  test('a browsed explanation stays put while the game goes on', async ({ page }) => {
    await tapMoves(page, 'e2e4', 'c7c5');
    await prev(page).click();
    await expect(body(page)).toContainText('1. e4:');
    await tapMoves(page, 'g1f3');
    await expect(body(page)).toContainText('1. e4:');

    await next(page).click();
    await expect(body(page)).toContainText('1…c5:');
    await next(page).click();
    await expect(body(page)).toContainText('2. Nf3:');
    await expect(next(page)).toBeDisabled();
    await tapMoves(page, 'd7d6');
    await expect(body(page)).toContainText('2…d6:');
  });

  test('undoing the viewed move returns to the latest', async ({ page }) => {
    await tapMoves(page, 'e2e4', 'c7c5', 'g1f3');
    await prev(page).click();
    await expect(body(page)).toContainText('1…c5:');
    await page.locator('.actions [data-action="undo"]').click();
    await page.locator('.actions [data-action="undo"]').click();
    await expect(body(page)).toContainText('1. e4:');
    await expect(next(page)).toBeDisabled();
  });
});

test.describe('browsing on a small phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('the arrows are full touch targets', async ({ page }) => {
    await startLocalGame(page, { orientation: 'Face-to-face' });
    await page.locator('.actions [data-action="trainer"]').click();
    await tapMoves(page, 'e2e4');
    for (const box of await panel(page)
      .locator('.opening__nav')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
  });
});
