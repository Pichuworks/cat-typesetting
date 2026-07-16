import { expect, test } from '@playwright/test';

test('creates the maximum postcard quantity and restores the layout mode', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.getByRole('button', { name: '拼版方式' }).click();
  await page.getByRole('tab', { name: '固定尺寸 · 最大数量' }).click();
  await page.getByRole('spinbutton', { name: '成品宽度' }).fill('100');
  await page.getByRole('spinbutton', { name: '成品高度' }).fill('148');
  await page.getByRole('spinbutton', { name: '成品间距' }).fill('3');
  await page.getByRole('checkbox', { name: '允许旋转' }).check();
  await page.getByRole('button', { name: '计算并应用' }).click();

  await expect(page.locator('.product-item')).toHaveCount(2);
  await expect(page.getByText('当前条件最多可放置 2 个成品。')).toBeVisible();
  await expect(
    page.getByText('已为外围裁切标记自动预留空间；布局可用区域为 187.90 × 274.90 mm。'),
  ).toBeVisible();
  await expect(page.getByText('100.00 × 148.00 mm', { exact: true })).toBeVisible();

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.product-item')).toHaveCount(2);
  await page.getByRole('button', { name: '拼版方式' }).click();
  await expect(page.getByRole('tab', { name: '固定尺寸 · 最大数量' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('creates the largest A5-ratio products for a fixed quantity', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.getByRole('button', { name: '拼版方式' }).click();
  await page.getByRole('tab', { name: '固定数量 · 最大尺寸' }).click();
  await page.getByRole('spinbutton', { name: '数量' }).fill('2');
  await page.getByRole('spinbutton', { name: '目标宽高比' }).fill(String(148 / 210));
  await page.getByRole('spinbutton', { name: '成品间距' }).fill('0');
  await page.getByRole('checkbox', { name: '允许旋转' }).check();
  await page.getByRole('button', { name: '计算并应用' }).click();

  await expect(page.locator('.product-item')).toHaveCount(2);
  await expect(page.getByText('132.42 × 187.90 mm', { exact: true })).toBeVisible();
  await expect(
    page.getByText('已为外围裁切标记自动预留空间；布局可用区域为 187.90 × 274.90 mm。'),
  ).toBeVisible();
  await expect(page.getByText('几何可放置')).toBeVisible();
});
