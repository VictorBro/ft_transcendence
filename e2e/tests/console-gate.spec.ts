import { expect, test, type Page } from '@playwright/test';

import { watchConsole } from '../support/console-guard';

/**
 * The console gate itself, on what WebKit logs for a request that starts while
 * its page is being left: a prefetch passes, any other request fails the gate.
 */

/** Opens a page that fetches `url` as it is left, then leaves it. */
async function leaveWhileFetching(page: Page, url: string): Promise<void> {
  const html = (script: string) =>
    `<!doctype html><html lang="en"><title>gate</title><link rel="icon" href="data:," /><script>${script}</script></html>`;
  const fetching = `addEventListener('pagehide', () => void fetch(${JSON.stringify(url)}).catch(() => {}))`;
  await page.route('**/gate/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: html(route.request().url().endsWith('/first') ? fetching : ''),
    }),
  );
  await page.goto('/gate/first');
  await page.goto('/gate/second');
  // The message comes with no event to wait for, some time after the page is left.
  await page.waitForTimeout(500);
}

test('a prefetch that starts as its page is left passes', async ({ page }) => {
  const violations = watchConsole(page);
  await leaveWhileFetching(page, '/gate/link?_rsc=1');
  expect(violations).toEqual([]);
});

test('any other request WebKit blocks there still fails', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'Only WebKit logs it');
  const violations = watchConsole(page);
  await leaveWhileFetching(page, '/gate/data');
  expect(violations.map((violation) => violation.kind)).toEqual(['pageerror']);
});

test('a prefetch of another origin still fails', async ({ page, browserName }) => {
  test.skip(browserName !== 'webkit', 'Only WebKit logs it');
  const violations = watchConsole(page);
  await leaveWhileFetching(page, 'https://example.com/?_rsc=1');
  expect(violations.map((violation) => violation.kind)).toContain('pageerror');
});
