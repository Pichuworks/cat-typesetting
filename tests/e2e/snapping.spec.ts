import { expect, test } from '@playwright/test';

test('snaps a dragged product to Printable Box and uses the configured nudge step', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const snapToggle = page.getByRole('checkbox', { name: '吸附' });
  await expect(snapToggle).toBeChecked();
  const canvas = page.getByRole('application', { name: '拼版画布' });
  const hitTarget = page.locator('.item-hit-target');
  const trim = page.locator('.trim-box');
  await expect(hitTarget).toHaveCount(1);
  const canvasBounds = await canvas.boundingBox();
  const itemBounds = await hitTarget.boundingBox();
  expect(canvasBounds).not.toBeNull();
  expect(itemBounds).not.toBeNull();
  if (canvasBounds === null || itemBounds === null) return;

  const startX = itemBounds.x + itemBounds.width / 2;
  const startY = itemBounds.y + itemBounds.height / 2;
  const cssPxPerMm = canvasBounds.width / 210;
  const currentLeftMm = Number(await trim.getAttribute('x'));
  const rawTargetLeftMm = 4;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + (rawTargetLeftMm - currentLeftMm) * cssPxPerMm, startY, {
    steps: 8,
  });

  await expect(page.getByTestId('snap-guides')).toHaveCount(1);
  await expect(page.locator('.snap-guide[data-axis="x"]')).toHaveAttribute('x1', '3');
  await expect.poll(async () => Number(await trim.getAttribute('x'))).toBeCloseTo(3, 8);
  await page.mouse.up();
  await expect(page.getByTestId('snap-guides')).toHaveCount(0);

  await page.getByRole('spinbutton', { name: '微调步长' }).fill('0.25');
  await canvas.press('ArrowRight');
  await expect.poll(async () => Number(await trim.getAttribute('x'))).toBeCloseTo(3.25, 8);
  await canvas.press('ArrowRight');
  await expect.poll(async () => Number(await trim.getAttribute('x'))).toBeCloseTo(3.5, 8);
  await canvas.press('Control+z');
  await expect.poll(async () => Number(await trim.getAttribute('x'))).toBeCloseTo(3.25, 8);
});
