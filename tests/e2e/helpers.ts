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
  }
}

export async function drag(page: Page, from: string, to: string): Promise<void> {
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
