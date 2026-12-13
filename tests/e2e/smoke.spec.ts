import { expect, test } from '@playwright/test';

test('loads the page', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Millennium Chess' })).toBeVisible();
});
