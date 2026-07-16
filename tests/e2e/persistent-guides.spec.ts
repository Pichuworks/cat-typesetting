import { expect, test } from '@playwright/test';

test('creates, snaps to, locks, restores, and deletes persistent guides', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.getByRole('button', { name: '添加垂直辅助线' }).click();
  const verticalGuide = page.locator('.project-guide[data-axis="vertical"]');
  await expect(verticalGuide).toHaveCount(1);
  const position = page.getByRole('spinbutton', { name: '辅助线位置' });
  await position.fill('42.5');
  await position.press('Enter');
  await expect(verticalGuide.locator('.project-guide-line')).toHaveAttribute('x1', '42.5');

  const canvas = page.getByRole('application', { name: '拼版画布' });
  const canvasBounds = await canvas.boundingBox();
  const item = page.locator('.item-hit-target');
  const itemBounds = await item.boundingBox();
  expect(canvasBounds).not.toBeNull();
  expect(itemBounds).not.toBeNull();
  if (canvasBounds === null || itemBounds === null) return;
  const trim = page.locator('.trim-box');
  const currentLeftMm = Number(await trim.getAttribute('x'));
  const cssPxPerMm = canvasBounds.width / 210;
  const startX = itemBounds.x + itemBounds.width / 2;
  const startY = itemBounds.y + itemBounds.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + (43.5 - currentLeftMm) * cssPxPerMm, startY, { steps: 8 });
  await expect.poll(async () => Number(await trim.getAttribute('x'))).toBeCloseTo(42.5, 8);
  await page.mouse.up();

  await page.mouse.click(
    canvasBounds.x + 42.5 * cssPxPerMm,
    canvasBounds.y + canvasBounds.height * 0.1,
  );
  await page.getByRole('button', { name: '锁定辅助线' }).click();
  await expect(verticalGuide).toHaveAttribute('data-locked', 'true');
  await canvas.press('Delete');
  await expect(verticalGuide).toHaveCount(1);

  await page.getByRole('button', { name: '添加水平辅助线' }).click();
  await expect(page.locator('.project-guide[data-axis="horizontal"]')).toHaveCount(1);
  await page.getByRole('button', { name: '删除辅助线' }).click();
  await expect(page.locator('.project-guide[data-axis="horizontal"]')).toHaveCount(0);

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.project-guide[data-axis="vertical"]')).toHaveCount(1);
  await expect(page.locator('.project-guide[data-axis="vertical"]')).toHaveAttribute(
    'data-locked',
    'true',
  );
  await expect
    .poll(async () => Number(await page.locator('.trim-box').getAttribute('x')))
    .toBeCloseTo(42.5, 8);

  const restoredCanvasBounds = await canvas.boundingBox();
  expect(restoredCanvasBounds).not.toBeNull();
  if (restoredCanvasBounds === null) return;
  await page.mouse.click(
    restoredCanvasBounds.x + 42.5 * (restoredCanvasBounds.width / 210),
    restoredCanvasBounds.y + restoredCanvasBounds.height * 0.1,
  );
  await page.getByRole('button', { name: '解锁辅助线' }).click();
  await page.getByRole('button', { name: '删除辅助线' }).click();
  await expect(page.locator('.project-guide')).toHaveCount(0);
});
