import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { readJpegDensity } from '../../src/metadata/jpeg-density';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('completes the first-delivery P708 postcard workflow at 600 PPI', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.getByText('Epson P708 / A4 / 示例值')).toBeVisible();

  await page.getByLabel('选择导入图片文件').setInputFiles([
    { name: 'postcard-front.png', mimeType: 'image/png', buffer: onePixelPng },
    { name: 'postcard-back.png', mimeType: 'image/png', buffer: onePixelPng },
  ]);
  await expect(page.getByText('postcard-front.png')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('postcard-back.png')).toBeVisible({ timeout: 120_000 });

  await page.getByRole('button', { name: '拼版方式' }).click();
  let imposition = page.getByRole('dialog', { name: '自动拼版' });
  await imposition.getByRole('spinbutton', { name: '成品宽度' }).fill('100');
  await imposition.getByRole('spinbutton', { name: '成品高度' }).fill('148');
  await imposition.getByRole('spinbutton', { name: '数量' }).fill('2');
  await imposition.getByRole('spinbutton', { name: '成品间距' }).fill('0');
  await imposition.getByRole('combobox', { name: '资源不足时' }).selectOption('cycle');
  await imposition.getByRole('button', { name: '创建成品' }).click();
  await imposition.getByRole('button', { name: '自动拼版' }).click();

  const trimCoordinates = () =>
    page.locator('.trim-box').evaluateAll((elements) =>
      elements.map((element) => ({
        x: element.getAttribute('x'),
        y: element.getAttribute('y'),
      })),
    );
  const zeroGapCoordinates = await trimCoordinates();
  await imposition.getByRole('spinbutton', { name: '成品间距' }).fill('3');
  await imposition.getByRole('button', { name: '自动拼版' }).click();
  await expect.poll(trimCoordinates).not.toEqual(zeroGapCoordinates);

  await expect(page.locator('.trim-box')).toHaveCount(2);
  await expect(page.locator('.bleed-box')).toHaveCount(2);
  await expect(page.locator('.item-preview')).toHaveCount(2);
  expect(await page.locator('[data-layer="crop-marks"] line').count()).toBeGreaterThan(0);
  await imposition.getByRole('button', { name: '关闭拼版面板' }).click();

  await page.getByRole('button', { name: '导出', exact: true }).click();
  const summary = page.getByRole('region', { name: '导出摘要' });
  await expect(summary.getByText('4819 × 6874 px')).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: '导出 PPI' })).toHaveValue('600');

  const downloadPromise = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByRole('button', { name: '开始导出' }).click();
  const download = await downloadPromise;
  await expect(page.getByText('已验证 4819 × 6874 px · 600 PPI · 8-bit')).toBeVisible({
    timeout: 120_000,
  });
  const downloadPath = await download.path();
  if (downloadPath === null) throw new Error('600 PPI JPEG download path unavailable');
  expect(readJpegDensity(new Uint8Array(await readFile(downloadPath)))).toEqual({
    jfif: { unit: 1, xDensity: 600, yDensity: 600 },
    exif: { resolutionUnit: 2, ppiX: 600, ppiY: 600 },
  });

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.getByText('postcard-front.png')).toBeVisible();
  await expect(page.getByText('postcard-back.png')).toBeVisible();
  await expect(page.locator('.asset-thumbnail img')).toHaveCount(2);
  await expect(page.locator('.trim-box')).toHaveCount(2);
  await expect(page.locator('.item-preview')).toHaveCount(2);

  await page.getByRole('button', { name: '拼版方式' }).click();
  imposition = page.getByRole('dialog', { name: '自动拼版' });
  await expect(imposition.getByRole('spinbutton', { name: '成品间距' })).toHaveValue('3');
});
