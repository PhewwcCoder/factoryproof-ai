import { test, expect, type Page } from '@playwright/test';
import type { Workspace } from '../lib/types';

async function compared(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with Sample Documents' }).first().click();
  await page.waitForURL('**/workspace/evidence');
  const state = async (): Promise<Workspace> => (await page.request.get('/api/workspace')).json();
  await expect
    .poll(async () => (await state()).documents.filter((d) => d.processing_status === 'ready').length, { timeout: 45000 })
    .toBe(8);
  await page.getByRole('link', { name: 'Cross-buyer comparison', exact: true }).click();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await expect(page.locator('.comparison-summary .status-pie strong')).toHaveText('17');
}
test('a saved comparison stays when a script cannot load or the visitor leaves and returns', async ({ page }) => {
  await compared(page);
  // A rebuilt app no longer serves the files an open tab still asks for.
  await page.route(/\/_next\/.*\.js/, (r) => r.abort());
  await page.getByRole('button', { name: /What to collect/ }).click();
  await page.locator('.collection-row button').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Review queue' }).click();
  await expect(page.getByRole('heading', { name: 'Review queue' })).toBeVisible();
  await page.locator('.review-row').first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.unroute(/\/_next\/.*\.js/);
  await page.getByRole('link', { name: 'Documentation' }).click();
  await expect(page).toHaveURL(/\/docs$/);
  await page.goBack();
  await expect(page.locator('.review-row')).toHaveCount(17);
  await expect(page.getByText('No comparison yet')).toHaveCount(0);
});
test('reports show gaps, records and steps, and fit a phone', async ({ page }) => {
  await compared(page);
  await page.getByRole('link', { name: 'Reports', exact: true }).click();
  const first = page.getByRole('region', { name: 'Demo Buyer A' });
  for (const title of ['What you lack (3)', 'What you have (2)', 'What to do (3)'])
    await expect(first.getByRole('heading', { name: title })).toBeVisible();
  await expect(first).toContainText('Draft: 0 of 5 findings approved.');
  const queueLinks = page.getByRole('link', { name: 'Open review queue', exact: true });
  await expect(queueLinks).toHaveCount(3);
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
  }
  await queueLinks.last().click();
  await expect(page.getByRole('heading', { name: 'Review queue' })).toBeVisible();
});
