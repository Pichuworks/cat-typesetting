import { expect, test } from '@playwright/test';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('imports a local raster, places its preview, and restores it after refresh', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.locator('input[accept*="image/jpeg"]').setInputFiles({
    name: 'local-proof.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  });
  await expect(page.getByText('local-proof.png')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('1 × 1 px · 8-bit GRAY')).toBeVisible();

  await page.getByRole('button', { name: '拼版方式' }).click();
  await page.getByRole('button', { name: '创建成品' }).click();
  await page.getByRole('button', { name: '自动拼版' }).click();
  await expect(page.locator('.item-preview')).toHaveCount(1);

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.getByText('local-proof.png')).toBeVisible();
  await expect(page.locator('.asset-thumbnail img')).toHaveCount(1);
  await expect(page.locator('.item-preview')).toHaveCount(1);
});
