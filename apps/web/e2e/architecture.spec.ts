import { test, expect } from '@playwright/test';

test('architecture viewer switches pipelines and works by keyboard', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/architecture');
  const labels = page.locator('.flow li button'),
    card = page.locator('.step-card');
  await page.locator('.viewer').scrollIntoViewIfNeeded();
  await expect(labels).toHaveCount(9);
  // Reduced motion: nothing moves until Play is pressed.
  await expect(page.locator('.packet')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.getByRole('tab', { name: /Evidence pipeline/ }).focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('tab', { name: /Ask records/ })).toBeFocused();
  await expect(labels).toHaveCount(10);
  await labels.nth(7).focus();
  await page.keyboard.press('Enter');
  await expect(card.getByRole('heading')).toHaveText('Primary model');
  await card.getByRole('button', { name: 'Next' }).click();
  await expect(card.getByRole('heading')).toHaveText('Line check');
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(true);
  }
  expect(errors).toEqual([]);
});
test('sample data travels through the chart until a box is chosen', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/architecture');
  const packet = page.locator('.packet'),
    title = page.locator('.step-card').getByRole('heading');
  await expect(packet.first()).toHaveText('phone photo');
  await expect(title).toHaveText('Vision OCR');
  await expect(packet.last()).toHaveText('fire_drill.pdf');
  await page.getByRole('tab', { name: /FP-Extract/ }).click();
  await expect(packet).toHaveText('Bangla + form pages');
  await page.locator('.flow li button').nth(6).click();
  await expect(title).toHaveText('FP-Extract');
  await expect(packet).toHaveCount(0);
  await page.getByRole('button', { name: 'Play' }).click();
  await expect(packet).toHaveText('{ date, quote, page: 1 }');
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(packet).toHaveCount(0);
});
test('workspace screens open without the server and follow Back, Forward and reload', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with Sample Documents' }).first().click();
  await expect(page.locator('.evidence-row')).toHaveCount(8, { timeout: 30000 });
  await expect(page.locator('.evidence-row').first()).toContainText('01_fire_drill_log.pdf');
  await expect(page.locator('.evidence-row').last()).toContainText('08_first_aid_inspection_bn.txt');
  await expect
    .poll(async () => JSON.stringify(await (await page.request.get('/api/workspace')).json()).includes('"processing"'), { timeout: 45000 })
    .toBe(false);
  await page.waitForTimeout(1500);
  const calls: string[] = [];
  page.on('request', (r) => r.url().startsWith('http') && calls.push(r.url()));
  const title = page.locator('main h1');
  await page.getByRole('link', { name: 'Buyer requirements', exact: true }).click();
  await expect(title).toHaveText('Buyer requirements');
  await page.getByRole('link', { name: 'Assistant', exact: true }).click();
  await page.getByRole('link', { name: 'Contradictions' }).click();
  await expect(title).toHaveText('Find contradictions');
  await expect(page).toHaveURL(/\/workspace\/conflicts$/);
  expect(calls).toEqual([]);
  await page.goBack();
  await page.goBack();
  await expect(title).toHaveText('Buyer requirements');
  await page.goForward();
  await expect(page).toHaveURL(/\/workspace\/ask$/);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Assistant', exact: true })).toHaveAttribute('aria-current', 'page');
});
