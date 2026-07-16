import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 360, height: 800 } });

test('opens the print reference inside a narrow viewport and closes it with Escape', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: '帮助' }).click();

  const dialog = page.getByRole('dialog', { name: '印前参考' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/16-bit RGB TIFF/)).toBeVisible();

  const bounds = await dialog.boundingBox();
  if (bounds === null) throw new Error('Help dialog has no layout bounds');
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(360);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(800);

  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
