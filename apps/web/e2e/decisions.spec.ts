import { test, expect, type Page } from '@playwright/test';
import { pdfText } from './pdf';
import type { Workspace } from '../lib/types';

const state = async (page: Page): Promise<Workspace> => (await page.request.get('/api/workspace')).json();
const runButton = (p: Page) => p.getByRole('button', { name: /^(?:Re)?run comparison$/i });
const row = (page: Page, title: string) => page.locator('.comparison-row').filter({ hasText: title });
async function compare(page: Page) {
  const old = (await state(page)).run?.id;
  // R01–R07 are defined on the original Buyer A + B pair; Buyer C is covered by trial.spec.ts and
  // dashboard.spec.ts. Selection resets on navigation, so scope every run here.
  await page.getByRole('checkbox', { name: /Demo Buyer C/ }).uncheck();
  await runButton(page).click();
  await expect(page.locator('.comparison-summary .status-pie strong')).toHaveText('10');
  await expect.poll(async () => (await state(page)).run?.id).not.toBe(old);
  const run = (await state(page)).run!;
  await expect(page.locator('.comparison-summary')).toHaveAttribute('data-run-id', run.id);
  await expect(page.locator('main')).not.toContainText(run.id);
  return run;
}
async function start(page: Page) {
  await page.goto('/');
  await page
    .getByRole('button', { name: /Try with Sample Documents/i })
    .first()
    .click();
  await page.waitForURL('**/workspace/evidence');
  await expect
    .poll(async () => (await state(page)).documents.filter((d) => d.processing_status === 'ready').length, {
      timeout: 45000,
    })
    .toBe(8);
  await page.goto('/workspace/compare');
}
async function edit(page: Page, training = false) {
  await page.goto('/workspace/buyers');
  await page.getByRole('button', { name: training ? /Demo Buyer B/ : /Demo Buyer A/ }).click();
  const rules = page
    .locator('.requirement-row')
    .filter({ hasText: training ? 'Safety training' : 'Fire drill record' });
  await rules.getByRole('button', { name: /Edit rule/ }).click();
  await page.getByLabel(training ? 'Numeric threshold' : 'Date window (months)').fill(training ? '28' : '9');
  const txt = page.getByLabel('Requirement text');
  await txt.fill(
    (await txt.inputValue()).replace(
      training ? '25 attendees' : '6 calendar',
      training ? '28 attendees' : '9 calendar',
    ),
  );
  const confirm = page.getByRole('checkbox', { name: /reviewed/i });
  await confirm.check();
  await page.getByRole('button', { name: 'Save requirement' }).click();
  await expect(page.getByText(/Requirement saved/)).toBeVisible();
  await page.goto('/workspace/compare');
}
async function reports(page: Page) {
  await page.goto('/workspace/reports');
  for (const [i, b] of ['A', 'B'].entries()) {
    const download = page.waitForEvent('download');
    await page
      .getByRole('button', { name: 'Download PDF', exact: true })
      .nth(i)
      .click();
    const body = await pdfText(await download);
    expect(body).toContain('What to do (');
    expect(body).not.toContain((i ? 'A' : 'B') + '-WAGE-01');
    expect(body).toContain(b + '-TRAIN-01');
    expect(body).not.toContain((i ? 'A' : 'B') + '-FIRE-01');
    expect(body).toContain(i ? '12 calendar months' : '9 calendar months');
    expect(body).toContain(i ? '2025-12-26' : '2026-03-26');
  }
}
test('R01 to R02 preserves the earlier finding and updates the full decision trail', async ({ page }) => {
  await start(page);
  const old = await compare(page);
  await expect(page.locator('.comparison-table')).not.toContainText('01_fire_drill_log.pdf');
  await expect(page.locator('.comparison-table')).not.toContainText('Page 1 ·');
  const collect = page.getByRole('button', { name: /What to collect/ });
  await collect.click();
  await expect(page.getByText('4 requests · 6 affected checks')).toBeVisible();
  await expect(page.locator('.collection')).not.toContainText('Demo Threadworks Ltd.');
  const validity = page.locator('.collection-validity');
  await expect(validity).toHaveText('Valid until 2026-11-30; assessed on 2026-12-26.');
  await expect(validity).toHaveCSS('font-weight', '700');
  const wages = page.locator('.collection-row').filter({ hasText: 'Wage summary' });
  await expect(wages).toContainText('2026-09-01 through 2026-11-30');
  for (const key of ['A-WAGE-01', 'B-WAGE-01']) {
    const link = wages.getByRole('button', { name: new RegExp(key) });
    await link.click();
    await expect(page.locator('dialog')).toContainText(key);
    await expect(page.locator('dialog')).toContainText('No supporting document');
    await expect(page.locator('dialog mark')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(link).toBeFocused();
  }
  await page.getByRole('button', { name: /B-COMMITTEE-01/ }).click();
  await expect(page.locator('dialog mark')).toContainText('Worker representative signature');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Buyer results' }).click();
  await edit(page);
  await page.getByRole('checkbox', { name: /Demo Buyer C/ }).uncheck();
  await expect(page.getByText(/Inputs changed/)).toBeVisible();
  await expect(page.getByRole('button', { name: /collection requests/i })).toHaveCount(0);
  await expect(runButton(page)).toHaveClass(/primary/);
  await expect(row(page, 'Fire drill record')).toContainText('2026-06-26');
  await expect(page.locator('.comparison-summary')).toHaveAttribute('data-run-id', old.id);
  await collect.click();
  await expect(page.getByText('4 requests · 6 affected checks')).toBeVisible();
  await expect(page.getByText(/Inputs changed/)).toBeVisible();
  await runButton(page).click();
  await expect(row(page, 'Fire drill record').getByText('Supported', { exact: true })).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'View 3 collection requests' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('Supported by one.');
  await expect(page.locator('.comparison-summary .chart-key li', { hasText: 'Supported' }).locator('b')).toHaveText('5');
  await expect(page.getByRole('button', { name: 'Reusable evidence 2' })).toBeVisible();
  const fire = row(page, 'Fire drill record'),
    run = (await state(page)).run!;
  expect(run.id).not.toBe(old.id);
  await expect(fire).toContainText('2026-03-26');
  await expect(fire).toContainText('2025-12-26');
  await expect(fire.locator('.finding-button').first()).toHaveAccessibleDescription(/A-FIRE-01 · v2/);
  await expect(fire.locator('.finding-button').last()).toHaveAccessibleDescription(/B-FIRE-01 · v1/);
  await fire.locator('.finding-button').first().click();
  await expect(page.getByRole('dialog')).toContainText('A-FIRE-01 · Rule v2');
  await expect(page.locator('dialog mark')).toHaveText('Exercise date\n2026-04-26');
  await page.keyboard.press('Escape');
  await collect.click();
  await expect(page.getByText('3 requests · 5 affected checks')).toBeVisible();
  await expect(page.locator('.collection-row').filter({ hasText: 'A-FIRE-01' })).toHaveCount(0);
  await reports(page);
});

test('R05 changes training, reuse and both scoped reports', async ({ page }) => {
  await start(page);
  await edit(page, true);
  const run = await compare(page);
  const training = row(page, 'Safety training');
  await expect(training).toContainText('27');
  await expect(training).toContainText('28');
  await expect(training.getByText('Insufficient', { exact: true })).toHaveCount(1);
  await expect(page.locator('.comparison-summary .chart-key li', { hasText: 'Supported' }).locator('b')).toHaveText('3');
  await expect(page.getByRole('button', { name: 'Reusable evidence 0' })).toBeVisible();
  await page.getByRole('button', { name: /Reusable evidence/ }).click();
  await expect(page.locator('.comparison-row')).toHaveCount(0);
  await expect(page.getByText('No matching evidence groups')).toBeVisible();
  for (const buyer of ['buyer-a', 'buyer-b']) {
    const res = await page.request.get('/api/runs/' + run.id + '/report?buyer=' + buyer);
    const body = await res.text();
    expect(body).toContain(buyer === 'buyer-a' ? 'required at least 20' : 'required at least 28');
    expect(body).not.toContain(buyer === 'buyer-a' ? 'B-TRAIN-01' : 'A-TRAIN-01');
  }
});
test('R06 and R07, selection, history, reprocessing and reviewed report', async ({ page, baseURL }) => {
  await start(page);
  const [a, b, c] = await page.getByRole('checkbox').all();
  await c.uncheck();
  await b.uncheck();
  await runButton(page).click();
  await expect(page.locator('.comparison-summary .status-pie strong')).toHaveText('5');
  const first = (await state(page)).run!;
  const path = '/api/runs/' + first.id;
  expect((await page.request.get(path + '/report?buyer=')).status()).toBe(404);
  expect((await page.request.get(path + '/report?buyer=buyer-b')).status()).toBe(404);
  expect((await page.request.get(path + '/report?final=true&buyer=buyer-a')).status()).toBe(409);
  const post = async (url: string, data = {}) =>
    page.request.post(url, { headers: { Origin: baseURL! }, data });
  for (const f of first.findings)
    expect(
      (
        await post(path + '/findings/' + f.id + '/review', {
          decision: 'approved',
          note: 'Confirmed the saved result.',
        })
      ).ok(),
    ).toBe(true);
  await page.reload();
  await expect(b).not.toBeChecked();
  await b.check();
  await expect(page.getByText(/Inputs changed/)).toBeVisible();
  await b.uncheck();
  await expect(page.getByText(/Inputs changed/)).toHaveCount(0);
  await a.uncheck();
  await expect(runButton(page)).toBeDisabled();
  await b.check();
  await runButton(page).click();
  await expect(page.locator('.comparison-header strong')).toHaveText(['Demo Buyer B']);
  await expect(page.getByText(/Comparison complete/)).toHaveCount(0);
  const second = (await state(page)).run!;
  expect(second.findings).toHaveLength(5);
  expect(second.findings.every((f) => !f.review && f.requirement.buyer_id === 'buyer-b')).toBe(true);
  const report = await page.request.get(path + '/report?final=true&buyer=buyer-a');
  expect(report.ok()).toBe(true);
  expect(await report.text()).toContain('INSUFFICIENT');
  expect((await report.json()).reviewed).toBe(true);
  expect(await report.text()).toContain('Confirmed the saved result.');
  expect(await report.text()).not.toContain('B-WAGE');
  const id = second.findings.find((f) => f.document_id)!.document_id;
  expect((await post('/api/documents/' + id + '/process')).ok()).toBe(true);
  await expect
    .poll(async () => (await state(page)).documents.find((d) => d.id === id)?.processing_status, {
      timeout: 45000,
    })
    .toBe('ready');
  await page.reload();
  await expect(page.getByText(/Inputs changed/)).toBeVisible();
});
