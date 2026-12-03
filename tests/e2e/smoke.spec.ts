import { expect, test } from '@playwright/test';

test.describe('application shell', () => {
  test('serves the app and bootstraps the root component', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/PixPro/);
    await expect(page.locator('app-root')).toBeVisible();
  });
});
