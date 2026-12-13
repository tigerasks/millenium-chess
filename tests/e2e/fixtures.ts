import { test as base, expect } from '@playwright/test';

interface ConsoleGuardOptions {
  /** Console errors a test expects, such as a deliberate 404. */
  allowedConsoleErrors: RegExp[];
}

/** Playwright `test` that fails when the page logs an unexpected console error (03 §M9). */
export const test = base.extend<ConsoleGuardOptions & { consoleGuard: undefined }>({
  allowedConsoleErrors: [[], { option: true }],
  consoleGuard: [
    async ({ page, allowedConsoleErrors }, use) => {
      const errors: string[] = [];
      page.on('console', (message) => {
        if (message.type() !== 'error') return;
        const text = message.text();
        if (!allowedConsoleErrors.some((pattern) => pattern.test(text))) errors.push(text);
      });
      page.on('pageerror', (error) => errors.push(error.message));
      await use(undefined);
      expect(errors, 'unexpected console errors').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
