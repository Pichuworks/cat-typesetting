import { expect, test } from '@playwright/test';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('edits image content independently from Trim and crop marks', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.locator('input[accept*="image/jpeg"]').setInputFiles({
    name: 'content-edit.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  });
  await expect(page.getByText('content-edit.png')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('1 × 1 px · 8-bit GRAY')).toBeVisible();
  await page.getByRole('button', { name: '拼版方式' }).click();
  await page.getByRole('button', { name: '创建成品' }).click();
  await page.getByRole('button', { name: '自动拼版' }).click();
  await page.getByRole('button', { name: '关闭拼版面板' }).click();

  const product = page.locator('.product-item');
  const hitTarget = product.locator('.item-hit-target');
  const trim = product.locator('.trim-box');
  const preview = product.locator('.item-preview');
  const cropMark = page.locator('.crop-mark');
  await expect(product).toHaveCount(1);
  await expect(hitTarget).toHaveCount(1);
  await expect(preview).toHaveCount(1);
  expect(await cropMark.count()).toBeGreaterThan(0);
  const trimXBefore = await trim.getAttribute('x');
  const previewXBefore = await preview.getAttribute('x');
  const cropXBefore = await cropMark.first().getAttribute('x1');

  await hitTarget.dblclick();
  await expect(product).toHaveAttribute('data-image-editing', 'true');
  await expect(product.locator('.image-edit-overlay')).toHaveCount(1);
  await expect(product.locator('.selection-handles')).toHaveCount(0);

  const hitBounds = await hitTarget.boundingBox();
  expect(hitBounds).not.toBeNull();
  if (hitBounds === null) return;
  const startX = hitBounds.x + hitBounds.width / 2;
  const startY = hitBounds.y + hitBounds.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 20, startY + 10, { steps: 5 });
  await page.mouse.up();

  await expect.poll(() => preview.getAttribute('x')).not.toBe(previewXBefore);
  await expect(trim).toHaveAttribute('x', trimXBefore ?? '');
  expect(await cropMark.first().getAttribute('x1')).toBe(cropXBefore);

  await page.getByRole('application', { name: '拼版画布' }).press('Control+z');
  await expect(preview).toHaveAttribute('x', previewXBefore ?? '');
  await expect(trim).toHaveAttribute('x', trimXBefore ?? '');
  await page.getByRole('application', { name: '拼版画布' }).press('Escape');
  await expect(product).toHaveAttribute('data-image-editing', 'false');
  await expect(product.locator('.selection-handles')).toHaveCount(1);
});
