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
  for (const extension of ['pdf', 'md', 'xlsx', 'csv', 'txt'])
    await expect(page.locator(`.document-name[title$=".${extension}"] svg`).first()).toBeVisible();
  await expect(page.locator('.document-name small')).toHaveCount(0);
  await expect(page.locator('.document-name strong').first()).toHaveCSS('white-space', 'nowrap');

  // The Bangla record: normalised value, verbatim Bangla passage.
  await page.getByRole('button', { name: 'Inspect 08_first_aid_inspection_bn.txt' }).click();
  await expect(page.getByRole('dialog').getByText('2026-12-10').first()).toBeVisible();
  await expect(page.getByRole('dialog').getByText('১০/১২/২০২৬').first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Cross-buyer comparison', exact: true }).click();
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/api/runs',
    async (route) => {
      await hold;
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Run comparison' }).click();
  try {
    await expect(page.locator('.analysis-pages svg')).toHaveCount(3);
    await expect(page.locator('.comparison-progress')).toBeVisible();
    await expect(page.locator('.analysis-pages svg').first()).toHaveCSS('animation-name', 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(page.locator('.analysis-pages svg').first()).toHaveCSS('animation-name', 'stack-documents');
  } finally {
    release();
  }
  await expect(page.locator('.comparison-summary .status-pie strong')).toHaveText('17');

  await expect(page.locator('.comparison-progress')).toHaveCount(0);
  await expect(page.locator('.comparison-summary .chart-key b')).toHaveText(['8', '6', '3', '0']);
  await expect(page.locator('.buyer-coverage meter')).toHaveCount(3);
  await page.getByRole('link', { name: 'My company', exact: true }).click();
  const dashboard = page.locator('.dashboard');
  await expect(dashboard.getByText('Evidence Readiness Score')).toBeVisible();
  await expect(dashboard.locator('.score-value strong')).toHaveText('56');
  await expect(dashboard.locator('.buyer-bar')).toHaveCount(3);
  await expect(dashboard.getByText('expired 26 days ago')).toBeVisible();
  await dashboard
    .getByRole('button', { name: 'PPE distribution record, Demo Buyer C: Insufficient' })
    .click();
  await expect(
    page
      .getByRole('dialog')
      .getByText(/required at least 80/)
      .first(),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Switch language to Bangla' }).click();
  await expect(page.getByRole('heading', { name: 'আমার প্রতিষ্ঠান' })).toBeVisible();
  await expect(dashboard.getByText('প্রমাণ প্রস্তুতি স্কোর')).toBeVisible();
  await expect(dashboard.locator('.score-value strong')).toHaveText('৫৬');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'আমার প্রতিষ্ঠান' })).toBeVisible();
  await page.getByRole('button', { name: 'ভাষা ইংরেজিতে বদলান' }).click();
  await expect(page.getByRole('heading', { name: 'My company' })).toBeVisible();
  await page.getByRole('link', { name: /Documents/ }).click();
  await expect(page.locator('.company-records .status-pie strong')).toHaveText('8');
  await expect(page.locator('.evidence-row')).toHaveCount(8);
  await expect(page.getByRole('link', { name: 'Evidence vault' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a new buyer opens an empty checklist and keeps its own requirements on mobile', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with Sample Documents' }).first().click();
  await page.waitForURL('**/workspace/evidence');
  await page.getByRole('link', { name: 'Buyer requirements', exact: true }).click();
  await expect(page.locator('.requirement-row')).toHaveCount(5);
  await page.locator('.requirement-row summary').first().click();
  await expect(page.locator('details[open] .rule-description')).toContainText('6 calendar months');
  await page.getByRole('button', { name: 'Add buyer' }).click();
  await page.getByLabel('Buyer name').fill('Sample buyer');
  await page.getByRole('button', { name: 'Create buyer' }).click();
  await expect(page.getByText('No requirements yet')).toBeVisible();
  await page.getByRole('button', { name: 'Add requirement' }).click();
  await page.getByLabel('Requirement title').fill('Drill log');
  await page.getByLabel('Requirement text').fill('A drill within the previous six months.');
  await page.getByLabel('Evidence type').fill('Fire drill');
  await page.getByRole('checkbox', { name: /reviewed/i }).check();
  await page.getByRole('button', { name: 'Save requirement' }).click();
  await expect(page.locator('.requirement-row')).toContainText('Drill log');
  await page.setViewportSize({ width: 360, height: 800 });
  const picker = page.getByRole('combobox', { name: 'Buyers' });
  await picker.selectOption({ label: 'Demo Buyer C' });
  await expect(page.locator('.requirement-row')).toHaveCount(7);
  await picker.selectOption({ label: 'Sample buyer' });
  await expect(page.locator('.requirement-row')).toHaveCount(1);
});
