import { test, expect } from '@playwright/test';

test('three buyers, multi-format records, readiness dashboard and Bangla interface', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with Sample Documents' }).first().click();
  await page.waitForURL('**/workspace/evidence');
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  await expect(nav.locator('.review-count')).toHaveCount(0);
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
  const formats = page.getByRole('list', { name: 'Supported file formats' });
  await expect(formats.getByRole('listitem')).toHaveText(['PDF', 'XLSX', 'CSV', 'Markdown', 'TXT']);
  await expect(formats.locator('li svg')).toHaveCount(5);
  await expect(page.locator('.supported-formats strong')).toHaveCount(0);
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
  const table = page.getByRole('region', { name: 'Results by buyer' });
  const fire = table.locator('.comparison-row').filter({ hasText: 'Fire drill record' });
  await expect(fire.locator('.requirement-cell')).toContainText('2026-04-26');
  await expect(fire.locator('.reason')).toHaveText([
    '6-month window from 2026-06-26', '12-month window from 2025-12-26', '12-month window from 2025-12-26',
  ]);
  await expect(table.locator('.no-rule')).toHaveCount(13);
  await expect(table.locator('.no-rule').first()).toHaveText('—');
  await expect(table.locator('.no-rule').first()).toHaveAttribute('title', 'No rule');
  await expect(table.getByText('Missing', { exact: true })).toHaveCount(3);
  await expect(table.getByText('Valid until 2026-11-30')).toHaveCount(1);
  await expect(page.locator('.comparison-summary .chart-key li').last()).toContainText('Inconclusive');
  await expect(page.getByRole('link', { name: /Review queue.*17/ })).toBeVisible();
  await expect(nav.locator('.review-count')).toHaveText('17');
  await expect(nav.getByRole('link').last()).toHaveAccessibleName('Assistant');
  await expect(page.getByRole('button', { name: 'Rerun comparison' })).toHaveClass(/secondary/);
  await expect(page.locator('.page-heading p')).toHaveCount(0);
  const shortcut = page.getByRole('button', { name: 'View 6 collection requests' });
  await expect(shortcut).toHaveClass(/primary/);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(table.locator('.no-rule').first()).toBeHidden();
  await expect(fire.locator('.mobile-buyer').first()).toBeVisible();
  await page.getByRole('button', { name: 'Switch language to Bangla' }).click();
  const menu = page.getByRole('button', { name: 'Toggle navigation' });
  await menu.click();
  await expect(nav.locator('.review-count')).toHaveText('১৭');
  await expect(nav.getByRole('link').last()).toHaveAccessibleName('সহকারী');
  await menu.click();
  await expect(page.getByRole('button', { name: '৬টি সংগ্রহের অনুরোধ দেখুন' })).toBeInViewport();
  await page.getByRole('button', { name: 'ভাষা ইংরেজিতে বদলান' }).click();
  await shortcut.press('Enter');
  await expect(page.getByRole('button', { name: /What to collect/ })).toBeFocused();
  await expect(page.getByRole('heading', { name: '6 requests · 9 affected checks' })).toBeInViewport();
  await page.getByRole('button', { name: 'Buyer results' }).click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('.buyer-coverage meter')).toHaveCount(3);
  await page.getByRole('link', { name: 'My company', exact: true }).click();
  const dashboard = page.locator('.dashboard');
  await expect(dashboard.getByText('Evidence Readiness Score')).toBeVisible();
  await expect(dashboard.locator('.score-value strong')).toHaveText('56');
  await expect(dashboard.locator('.score-date')).toHaveText('Assessment date 2026-12-26');
  const facts = dashboard.locator('.readiness-facts');
  await expect(facts.locator('.fact-row:not(.fact-file)')).toHaveText([
    '6 Records to collect', '2 Reusable records', '1 Expired certificate', '0 of 17 Reviewed',
  ]);
  await expect(dashboard.locator('.buyer-bar')).toHaveCount(3);
  await expect(dashboard.locator('.buyer-bar-head b')).toHaveText(['50', '50', '64']);
  await expect(dashboard.getByText('Gaps to close', { exact: true })).toHaveCount(0);
  await expect(dashboard.getByText('expired 26 days ago')).toBeVisible();
  await expect(dashboard.locator('.validity-marker')).toHaveText('Assessment date 2026-12-26');
  const ticks = await dashboard.locator('.today-tick').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
  expect(ticks).toHaveLength(2);
  expect(ticks[0]).toBeCloseTo(ticks[1], 0);
  const expired = facts.getByRole('button', { name: '1 Expired certificate' });
  await expired.press('Enter');
  await expect(page.getByRole('dialog')).toHaveAccessibleName('03_electrical_inspection_certificate.pdf');
  await expect(page.locator('dialog mark')).toContainText('2026-11-30');
  await page.keyboard.press('Escape');
  await expect(expired).toBeFocused();
  await facts.getByText('2 Reusable records').click();
  await expect(facts.locator('.fact-file')).toHaveCount(2);
  await facts.getByRole('button', { name: '01_fire_drill_log.pdf' }).click();
  await expect(page.getByRole('dialog')).toHaveAccessibleName('01_fire_drill_log.pdf');
  await page.keyboard.press('Escape');
  await facts.getByRole('link', { name: '0 of 17 Reviewed' }).click();
  await expect(page.locator('.review-row')).toHaveCount(17);
  await page.getByRole('link', { name: 'My company', exact: true }).click();
  await facts.getByRole('link', { name: '6 Records to collect' }).click();
  await expect(page.getByRole('heading', { name: '6 requests · 9 affected checks' })).toBeInViewport();
  await page.getByRole('link', { name: 'My company', exact: true }).click();
  await dashboard.getByRole('link', { name: 'View 6 collection requests' }).click();
  await expect(page.getByRole('heading', { name: '6 requests · 9 affected checks' })).toBeInViewport();
  await expect(page.getByRole('button', { name: /What to collect/ })).toBeFocused();
  await page.getByRole('link', { name: 'My company', exact: true }).click();
  await expect(dashboard.locator('.matrix')).toBeHidden();
  await dashboard.locator('.matrix-panel summary').press('Enter');
  await expect(dashboard.getByText('Select a cell to open its source.')).toHaveCount(0);
  await expect(dashboard.locator('.matrix')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const matrixScroll = dashboard.locator('.matrix-scroll');
  expect(await matrixScroll.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(dashboard.locator('.matrix-cell').first()).toHaveCSS('white-space', 'nowrap');
  await expect(dashboard.locator('.matrix tbody th').first()).toHaveCSS('position', 'sticky');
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

  await page.setViewportSize({ width: 1280, height: 720 });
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
