import { test, expect } from '@playwright/test';

test('controls wait for a slow connection instead of losing the click or leaking the password', async ({ page }) => {
  // Hold every script back, as weak venue Wi-Fi would.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\.js(\?|$)/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/login', { waitUntil: 'commit' });
  const submit = page.getByRole('button', { name: 'Sign in', exact: true }),
    demo = page.getByRole('button', { name: 'Try with Sample Documents' });
  await expect(submit).toBeDisabled();
  await expect(demo).toBeDisabled();
  await page.getByLabel('Email address').fill('nobody@example.invalid');
  await page.getByLabel('Password').fill('not-a-real-password');
  await page.getByLabel('Password').press('Enter');
  await page.waitForTimeout(500);
  expect(page.url()).not.toContain('password');
  release();
  await expect(submit).toBeEnabled();
  await expect(demo).toBeEnabled();
});
