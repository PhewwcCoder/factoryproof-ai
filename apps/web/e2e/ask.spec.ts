import { test, expect } from '@playwright/test';
import type { Answer } from '../lib/ask';
test('Ask answers from saved records, opens the source and stays inside one workspace', async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try with Sample Documents' }).first().click();
  await expect(page).toHaveURL(/workspace\/evidence/, { timeout: 30000 });
  await expect
    .poll(
      async () =>
        (await (await page.request.get('/api/workspace')).json()).documents.filter(
          (d: { processing_status: string }) => d.processing_status === 'ready',
        ).length,
      { timeout: 45000 },
    )
    .toBe(8);
  await page.goto('/workspace/ask');
  // Record questions need no model, so this result does not depend on the AI quota.
  const reply = page.waitForResponse('**/api/ask');
  await page.getByRole('button', { name: /renew our electrical inspection certificate/ }).click();
  const answer: Answer = await (await reply).json();
  expect(answer).toMatchObject({ mode: 'records', as_of: '2026-12-26', ai: { used: false, neurons: 0 } });
  expect(answer.items.length).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: answer.text })).toBeVisible();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(width)).toBe(
      true,
    );
  }
  const opener = page.getByRole('button', { name: /Open source/ }).first();
  await opener.click();
  await expect(page.getByRole('dialog').locator('mark').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();

  const send = (origin: string) =>
    page.request.post('/api/ask', { headers: { Origin: origin }, data: { question: 'Which documents do we have?' } });
  expect((await send('https://example.invalid')).status()).toBe(403);
  const stranger = await browser.newContext();
  const denied = await stranger.request.post(new URL('/api/ask', baseURL).href, {
    headers: { Origin: baseURL! },
    data: { question: 'Which documents do we have?' },
  });
  expect(denied.status()).toBe(401);
  await stranger.close();
});
