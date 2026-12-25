import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { BuyerRequest, CrossCheck } from '../lib/assist';
test('assistant finds the planted contradiction and drafts an editable reply', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with Sample Documents' }).first().click();
  await expect(page).toHaveURL(/workspace\/evidence/, { timeout: 30000 });
  const ready = async () =>
    (await (await page.request.get('/api/workspace')).json()).documents.filter(
      (d: { processing_status: string }) => d.processing_status === 'ready',
    ).length;
  await expect.poll(ready, { timeout: 45000 }).toBe(8);
  await page.goto('/workspace/ask');
  await page.getByRole('link', { name: 'Contradictions' }).click();
  await expect(page.getByRole('link', { name: 'Assistant', exact: true })).toHaveAttribute('aria-current', 'page');
  const sample = page.getByRole('complementary', { name: 'Attendance register' });
  await expect(sample).toContainText('Synthetic sample');
  const download = page.waitForEvent('download');
  await sample.getByRole('link', { name: 'Download CSV' }).click();
  const csv = await download;
  expect(csv.suggestedFilename()).toBe('09_attendance_register.csv');
  const expected = await readFile('../../datasets/public-demo/optional/09_attendance_register.csv');
  expect(await readFile(await csv.path())).toEqual(expected);
  expect(await ready()).toBe(8);
  await sample.getByRole('button', { name: 'Add to records' }).click();
  await expect.poll(ready, { timeout: 45000 }).toBe(9);
  await expect(sample.getByText('Added to records')).toBeVisible();
  await expect(sample.getByRole('button')).toHaveCount(0);
  const checked = page.waitForResponse('**/api/assist/conflicts');
  await page.getByRole('button', { name: 'Check records' }).click();
  const result: CrossCheck = await (await checked).json();
  // The headcount is calculated, so this holds with or without a model.
  expect(result.contradictions.filter((c) => c.found_by === 'rule')).toHaveLength(1);
  await expect(page.getByText(/82 people are recorded.*61 workers present/)).toBeVisible();
  const widths = async () => {
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
    }
    await page.setViewportSize({ width: 1280, height: 844 });
  };
  await widths();
  await page.getByRole('button', { name: /Open source/ }).first().click();
  await expect(page.getByRole('dialog').locator('mark').first()).toContainText('82 staff members');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Open source/ }).nth(1).click();
  await expect(page.getByRole('dialog').locator('mark').first()).toContainText('61 workers');
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Buyer request' }).click();
  await page.getByRole('button', { name: 'Use a sample message' }).click();
  const read = page.waitForResponse('**/api/assist/request');
  await page.getByRole('button', { name: 'Read request' }).click();
  const request: BuyerRequest = await (await read).json();
  expect(request.buyer?.key).toBe('buyer-a');
  expect(request.deadline).toMatchObject({ date: '2027-01-05', days_left: 10 });
  const status = (type: string) => request.items.find((i) => i.type === type)?.status;
  expect([status('fire_drill'), status('safety_training'), status('electrical_inspection'), status('wage_register')]).toEqual([
    'INSUFFICIENT',
    'SUPPORTED',
    'INSUFFICIENT',
    'MISSING',
  ]);
  const draft = page.getByLabel('Draft reply');
  await expect(draft).toHaveValue(/Dear Demo Buyer A/);
  await draft.fill('Edited');
  await expect(draft).toHaveValue('Edited');
  await widths();
  expect((await page.request.post('/api/documents/sample', { headers: { Origin: 'https://example.invalid' } })).status()).toBe(403);
});
