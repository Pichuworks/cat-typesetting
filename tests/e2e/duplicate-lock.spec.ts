import { expect, test } from '@playwright/test';

test('duplicates the selected product and locks its geometry', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.locator('.item-hit-target').click();
  await page.getByRole('tab', { name: '成品' }).click();
  await page.getByRole('button', { name: '复制成品' }).click();
  await expect(page.locator('.product-item')).toHaveCount(2);
  await expect(page.locator('.product-item[data-selected="true"]')).toHaveCount(1);

  await page.getByRole('checkbox', { name: '锁定成品' }).check();
  await expect(page.locator('.product-item[data-selected="true"][data-locked="true"]')).toHaveCount(
    1,
  );
  await expect(page.locator('.selection-handles')).toHaveCount(0);
});
