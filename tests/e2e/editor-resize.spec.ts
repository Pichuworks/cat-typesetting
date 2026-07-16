import { expect, test } from '@playwright/test';

test('resizes one product from an SVG corner handle and undoes the whole gesture', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.locator('.item-hit-target').click();
  const handle = page.locator('[data-testid^="resize-handle-south-east-"]');
  await expect(handle).toBeVisible();
  const bounds = await handle.boundingBox();
  if (bounds === null) throw new Error('Resize handle bounds are unavailable');

  const startX = bounds.x + bounds.width / 2;
  const startY = bounds.y + bounds.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 20, startY + 30, { steps: 4 });
  await page.mouse.up();

  await expect(
    page.getByRole('status', { name: '项目状态' }).getByText('100 × 148 mm 成品 · 110.14 × 163 mm'),
  ).toBeVisible();
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(
    page.getByRole('status', { name: '项目状态' }).getByText('100 × 148 mm 成品 · 100 × 148 mm'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: '重做' })).toBeEnabled();
});
