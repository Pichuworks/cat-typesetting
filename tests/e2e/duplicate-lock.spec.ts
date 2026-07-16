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

  const canvas = page.getByRole('application', { name: '拼版画布' });
  const canvasBounds = await canvas.boundingBox();
  expect(canvasBounds).not.toBeNull();
  if (canvasBounds === null) return;
  await canvas.click({
    position: { x: canvasBounds.width * 0.95, y: canvasBounds.height * 0.5 },
  });
  await expect(page.locator('.product-item[data-selected="true"]')).toHaveCount(0);
  await page.locator('.product-item[data-locked="true"] .item-hit-target').click();
  await expect(page.locator('.product-item[data-selected="true"][data-locked="true"]')).toHaveCount(
    1,
  );
  await expect(page.getByRole('button', { name: '删除所选成品' })).toBeDisabled();
  await page.getByRole('checkbox', { name: '锁定成品' }).uncheck();
  await expect(page.locator('.product-item[data-locked="true"]')).toHaveCount(0);
  await page.getByRole('button', { name: '删除所选成品' }).click();
  await expect(page.locator('.product-item')).toHaveCount(1);
  await expect(page.getByRole('toolbar', { name: '选区排列' })).toHaveCount(0);
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.locator('.product-item')).toHaveCount(2);
});
