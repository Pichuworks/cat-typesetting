import { expect, test } from '@playwright/test';

test('selects products by dragging a marquee across the paper', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.getByRole('button', { name: '拼版方式' }).click();
  const dialog = page.getByRole('dialog', { name: '固定尺寸拼版' });
  await dialog.getByRole('spinbutton', { name: '数量' }).fill('3');
  await dialog.getByRole('button', { name: '创建成品' }).click();
  await dialog.getByRole('button', { name: '关闭拼版面板' }).click();

  const canvas = page.getByRole('application', { name: '拼版画布' });
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  if (bounds === null) return;

  await page.mouse.move(bounds.x + 2, bounds.y + 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2, { steps: 8 });

  await expect(page.getByTestId('marquee-selection')).toBeVisible();
  await expect(page.locator('.product-item[data-selected="true"]')).toHaveCount(3);
  await page.mouse.up();
  await expect(page.getByTestId('marquee-selection')).toBeHidden();
  await expect(page.getByRole('toolbar', { name: '多选排列' })).toBeVisible();
});
