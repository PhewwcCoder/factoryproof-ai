import { test, expect } from '@playwright/test';

test('three buyers, multi-format records, readiness dashboard and Bangla interface', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with Sample Documents' }).first().click();
  await page.waitForURL('**/workspace/evidence');
  await expect
    .poll(
      async () =>
        (await (await page.request.get('/api/workspace')).json()).documents.filter(
          (d: { processing_status: string }) => d.processing_status === 'ready',
        ).length,
      { timeout: 45000 },
    )
    .toBe(8);
  await page.reload();
  for (const format of ['PDF', 'MD', 'XLSX', 'CSV', 'TXT'])
    await expect(page.locator('.format-chip', { hasText: format }).first()).toBeVisible();
  await expect(page.locator('.format-chip.bangla')).toHaveCount(1);

  // The Bangla record: normalised value, verbatim Bangla passage.
  await page.getByRole('button', { name: 'Inspect 08_first_aid_inspection_bn.txt' }).click();
  await expect(page.getByRole('dialog').getByText('2026-12-10').first()).toBeVisible();
  await expect(page.getByRole('dialog').getByText('১০/১২/২০২৬').first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Cross-buyer comparison', exact: true }).click();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await expect(page.getByText('17 requirements checked')).toBeVisible();

  await page.getByRole('link', { name: 'Overview', exact: true }).click();
  const dashboard = page.locator('.dashboard');
  await expect(dashboard.getByText('Evidence Readiness Score')).toBeVisible();
  await expect(dashboard.locator('.score-value strong')).toHaveText('56');
  await expect(dashboard.locator('.buyer-bar')).toHaveCount(3);
  await expect(dashboard.getByText('expired 26 days ago')).toBeVisible();
  await dashboard.getByRole('button', { name: 'PPE distribution record, Demo Buyer C: Insufficient' }).click();
  await expect(page.getByRole('dialog').getByText(/required at least 80/).first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Switch language to Bangla' }).click();
  await expect(page.getByRole('heading', { name: 'কর্মক্ষেত্রের সংক্ষিপ্ত চিত্র' })).toBeVisible();
  await expect(dashboard.getByText('প্রমাণ প্রস্তুতি স্কোর')).toBeVisible();
  await expect(dashboard.locator('.score-value strong')).toHaveText('৫৬');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'কর্মক্ষেত্রের সংক্ষিপ্ত চিত্র' })).toBeVisible();
  await page.getByRole('button', { name: 'ভাষা ইংরেজিতে বদলান' }).click();
  await expect(page.getByRole('heading', { name: 'Workspace overview' })).toBeVisible();
  expect(errors).toEqual([]);
});
