import { expect, test } from '@playwright/test';

test('runs the 16-bit colour-managed TIFF proof in a browser worker', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '专业影像引擎' })).toBeVisible();

  await page.getByRole('button', { name: /运行影像引擎检测/ }).click();
  await expect(page.getByTestId('proof-status')).toContainText('专业管线可用', {
    timeout: 120_000,
  });
  const details = page.getByTestId('proof-details');
  await expect(details).toContainText('16 / 16 / 16 bit RGB');
  await expect(details).toContainText('8（Deflate）');
  await expect(details).toContainText('600 × 600 PPI');
  await expect(details).toContainText('libvips 8.18.3');
});
