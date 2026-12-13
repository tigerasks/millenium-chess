import { expect, type Locator, type Page } from '@playwright/test';
import type {} from '../../src/app/test-hooks';

export function square(page: Page, name: string): Locator {
  return page.locator(`.board__square[data-square="${name}"]`);
}

export function pieceOn(page: Page, name: string): Locator {
  return page.locator(`.board .token[data-square="${name}"]`);
}

export async function tap(page: Page, name: string): Promise<void> {
  await square(page, name).click();
}

/** Plays moves given as "e2e4" by tapping origin then destination. */
export async function tapMoves(page: Page, ...moves: string[]): Promise<void> {
  for (const move of moves) {
    const from = move.slice(0, 2);
    const to = move.slice(2, 4);
    await expect(pieceOn(page, from)).toBeVisible();
    await tap(page, from);
    await tap(page, to);
    await expect(pieceOn(page, to)).toBeVisible();
    await settle(page);
  }
}

/** Waits until a pass-and-play turn (if any) has finished and nothing is animating. */
export async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const game = document.querySelector<HTMLElement>('.game');
    const board = document.querySelector<HTMLElement>('.board');
    const session = window.__mc?.session;
    if (!game || !board || !session) return false;
    if (board.getAnimations({ subtree: true }).length > 0) return false;
    if (game.dataset['orientation'] !== 'pass-and-play') return true;
    return board.classList.contains('board--turned') === (session.state.turn === 'b');
  });
}

export interface LocalGameOptions {
  orientation?: 'Pass-and-play' | 'Face-to-face';
  timeControl?: string;
}

/** Home → Play a Friend → choose options → Play. */
export async function startLocalGame(page: Page, options: LocalGameOptions = {}): Promise<void> {
  await page.getByRole('button', { name: 'Play a Friend' }).click();
  if (options.orientation) await page.getByLabel(options.orientation).check();
  if (options.timeControl) {
    await page.locator(`[data-time-control="${options.timeControl}"]`).click();
  }
  await pressPlay(page);
  await settle(page);
}

/** Presses Play on a setup screen, abandoning a saved game if asked (FR-6). */
export async function pressPlay(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForFunction(
    () => window.__mc?.session != null || document.querySelector('.dialog--abandon') !== null,
  );
  const abandon = page.locator('.dialog--abandon [data-action="abandon"]');
  if ((await abandon.count()) > 0) await abandon.click();
  await waitForSession(page);
}

export function area(page: Page, slot: 'top' | 'bottom'): Locator {
  return page.locator(`.game__slot--${slot} .player`);
}

export function playerArea(page: Page, color: 'w' | 'b'): Locator {
  return page.locator(`.player[data-color="${color}"]`);
}

export async function drag(page: Page, from: string, to: string): Promise<void> {
  await settle(page);
  const a = await square(page, from).boundingBox();
  const b = await square(page, to).boundingBox();
  if (!a || !b) throw new Error('square not visible');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
}

export function clock(page: Page, color: 'w' | 'b'): Locator {
  return page.locator(`.player__clock[data-clock="${color}"]`);
}

export function dialog(page: Page): Locator {
  return page.getByRole('dialog');
}

/** Waits until the test hooks and a session exist. */
export async function waitForSession(page: Page): Promise<void> {
  await page.waitForFunction(() => window.__mc?.session != null);
}

export interface ComputerGameOptions {
  rank?: string;
  colour?: 'Yugi (White)' | 'Random' | 'Marik (Black)';
  seed?: number;
}

/** Home → Play vs Computer → choose options → Play. */
export async function startComputerGame(
  page: Page,
  options: ComputerGameOptions = {},
): Promise<void> {
  await page.getByRole('button', { name: 'Play vs Computer' }).click();
  await expect(page.getByRole('heading', { name: 'Play vs Computer' })).toBeVisible({
    timeout: 15_000,
  });
  if (options.rank) await page.getByLabel(options.rank).check();
  if (options.colour) await page.getByText(options.colour, { exact: true }).click();
  if (options.seed !== undefined) {
    const seed = options.seed;
    await page.evaluate((s) => window.__mc?.setRandomSeed(s), seed);
  }
  await pressPlay(page);
}
