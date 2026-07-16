import { expect, test } from '@playwright/test';

const geometry = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const trim = document.querySelector<SVGRectElement>('.trim-box');
    const imposition = document.querySelector<SVGRectElement>('.imposition-box');
    if (trim === null || imposition === null) throw new Error('Production geometry is missing');
    const rect = (element: SVGRectElement) => ({
      x: Number(element.getAttribute('x')),
      y: Number(element.getAttribute('y')),
      width: Number(element.getAttribute('width')),
      height: Number(element.getAttribute('height')),
    });
    return { trim: rect(trim), imposition: rect(imposition) };
  });

test('centres one product in the Imposition Box, undoes, and restores it locally', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.locator('.product-item .item-hit-target').first().click();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');

  const before = await geometry(page);
  const arrange = page.getByRole('toolbar', { name: '选区排列' });
  await arrange.getByRole('button', { name: '在 Imposition Box 中水平居中' }).click();
  await arrange.getByRole('button', { name: '在 Imposition Box 中垂直居中' }).click();

  const centered = await geometry(page);
  expect(centered.trim.x + centered.trim.width / 2).toBeCloseTo(
    centered.imposition.x + centered.imposition.width / 2,
  );
  expect(centered.trim.y + centered.trim.height / 2).toBeCloseTo(
    centered.imposition.y + centered.imposition.height / 2,
  );

  await page.getByRole('button', { name: '撤销' }).click();
  await page.getByRole('button', { name: '撤销' }).click();
  await expect.poll(async () => (await geometry(page)).trim).toEqual(before.trim);

  await arrange.getByRole('button', { name: '在 Imposition Box 中水平居中' }).click();
  await arrange.getByRole('button', { name: '在 Imposition Box 中垂直居中' }).click();
  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  const restored = await geometry(page);
  expect(restored.trim.x).toBeCloseTo(centered.trim.x);
  expect(restored.trim.y).toBeCloseTo(centered.trim.y);
});
