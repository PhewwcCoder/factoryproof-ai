import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import type { Workspace } from '../lib/types';

// Native text on page two, blank cover. All PDF objects and xref offsets are ASCII.
function twoPages() {
  const stream =
    'BT /F1 12 Tf 40 710 Td (Evidence type: fire_drill) Tj 0 -20 Td (Scope: Synthetic Unit) Tj 0 -20 Td (Event date: 2026-11-16) Tj ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 612 792] >>',
    '<< /Type /Page /Parent 2 0 R >>',
    '<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let pdf = '%PDF-1.4\n',
    xref = 'xref\n0 7\n0000000000 65535 f \n';
  objects.forEach((obj, i) => {
    xref += String(pdf.length).padStart(10, '0') + ' 00000 n \n';
    pdf += i + 1 + ' 0 obj\n' + obj + '\nendobj\n';
  });
  return Buffer.from(
    pdf + xref + 'trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n' + pdf.length + '\n%%EOF\n',
  );
}
test('local private workspace, six buyers, page two, responsive keyboard review', async ({
  page,
  baseURL,
}) => {
  test.skip(!!process.env.BASE_URL, 'Only provision isolated local test users');
  const password = randomUUID(),
    email = randomUUID() + '@example.invalid';
  const user = spawnSync(
    process.execPath,
    ['scripts/provision-user.mjs', email, 'Synthetic six buyer fixture', 'administrator'],
    { env: { ...process.env, FACTORYPROOF_PASSWORD: password }, encoding: 'utf8' },
  );
  expect(user.status, user.stderr).toBe(0);
  const headers = { Origin: baseURL! };
  await page.goto('/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL('**/workspace');
  await page.goto('/workspace/compare');
  await expect(page.getByRole('button', { name: 'Run comparison' })).toBeDisabled();
  await expect(page.getByText('No comparison yet')).toBeVisible();
  const name = 'synthetic-unit-' + 'record'.repeat(20) + '.pdf';
  const uploaded = await page.request.post('/api/documents', {
    headers,
    multipart: { file: { name, mimeType: 'application/pdf', buffer: twoPages() } },
  });
  expect(uploaded.status()).toBe(202);
  const state = async (): Promise<Workspace> => (await page.request.get('/api/workspace')).json();
  for (let i = 0; i < 6; i++) {
    const buyer = await page.request.post('/api/buyers', {
      headers,
      data: { name: 'Synthetic ' + i + ' ' + 'LongName'.repeat(12) },
    });
    expect(buyer.ok()).toBe(true);
    const buyer_id = (await buyer.json()).id;
    const result = await page.request.post('/api/requirements', {
      headers,
      data: {
        buyer_id,
        id: 'new',
        title: 'Drill log',
        text: 'Drill within two months',
        version: 1,
        evidence_type: 'fire_drill',
        scope: 'Synthetic Unit',
        signatures: [],
        months: 2,
        period_start: null,
        period_end: null,
        minimum_frequency: null,
        minimum_value: null,
        mandatory_fields: ['event_date'],
        source_reference: 'Synthetic rule',
      },
    });
    expect(result.status()).toBe(200);
  }
  await expect
    .poll(async () => (await state()).documents[0].processing_status, { timeout: 45000 })
    .toBe('ready');
  await page.reload();
  await page.getByRole('button', { name: 'Run comparison' }).click();
  await expect(page.getByText('6 requirements checked')).toBeVisible();
  await expect(page.locator('.finding-button')).toHaveCount(6);
  await page.getByRole('button', { name: /What to collect/ }).click();
  await expect(page.getByText('No records to collect')).toBeVisible();
  await page.getByRole('button', { name: 'Buyer results' }).click();
  for (const width of [1440, 1280, 768, 720, 390, 320]) {
    await page.setViewportSize({ width, height: width === 720 ? 450 : 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(
      true,
    );
  }
  const opener = page.locator('.finding-button').last();
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('mark')).toHaveText('Event date: 2026-11-16');
  await expect(page.getByLabel('Source page')).toHaveValue('2');
  await page.getByRole('button', { name: 'Original preview' }).click();
  await expect(page.locator('iframe')).toHaveAttribute('src', /#page=2$/);
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByLabel('Review note').fill('Date and unit checked.');
  await page.getByRole('button', { name: 'Save review' }).click();
  await expect(opener).toContainText('Reviewed');
  await page.getByLabel('Toggle navigation').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('link', { name: 'Evidence vault' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Toggle navigation')).toBeFocused();
  const run = (await state()).run!;
  const report = await page.request.get('/api/runs/' + run.id + '/report?buyer=' + run.buyers![0].key);
  expect(await report.text()).toContain('Private evidence preparation');
  expect(await report.text()).not.toContain('demonstration report');
  await page.goto('/workspace/evidence');
  await page.getByRole('searchbox').fill('no-such-file');
  await expect(page.getByText('No matching evidence')).toBeVisible();
  await page.getByRole('searchbox').fill('2026-11-16');
  await expect(page.locator('.evidence-row')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
