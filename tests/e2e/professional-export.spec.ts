import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { readJpegDensity } from '../../src/metadata/jpeg-density';
import { readPngMetadata } from '../../src/metadata/png-density';
import { readClassicTiffMetadata } from '../../src/metadata/tiff-reader';

const grayAlphaPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('renders a local image through float XYZ to verified JPEG, PNG, TIFF, and PDF', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByLabel('选择导入图片文件').setInputFiles({
    name: 'gray-proof.png',
    mimeType: 'image/png',
    buffer: grayAlphaPng,
  });
  await expect(page.getByText('gray-proof.png')).toBeVisible({ timeout: 120_000 });

  await page.getByRole('button', { name: '拼版方式' }).click();
  const imposition = page.getByRole('dialog', { name: '自动拼版' });
  await expect(imposition.getByText('1 个可用资源')).toBeVisible();
  await imposition.getByRole('spinbutton', { name: '出血' }).fill('3');
  await imposition.getByRole('button', { name: '创建成品' }).click();
  await imposition.getByRole('button', { name: '自动拼版' }).click();
  await expect(page.getByText('已使用 1 次')).toBeVisible();
  await imposition.getByRole('button', { name: '关闭拼版面板' }).click();
  await expect(page.locator('.item-preview')).toHaveCount(1);

  await page.locator('.item-hit-target').click();
  await page.getByRole('tab', { name: '成品' }).click();
  await expect(page.getByText(/有效 PPI/)).toBeVisible();
  await page.getByRole('combobox', { name: '出血图像' }).selectOption('trim-only');

  await page.getByRole('button', { name: '导出' }).click();
  let summary = page.getByRole('region', { name: '导出摘要' });
  await expect(
    summary.locator('.export-summary-row').filter({ hasText: '未填满出血' }),
  ).toContainText('1 项');
  await page
    .getByRole('dialog', { name: '导出拼版文件' })
    .locator('.dialog-header')
    .getByRole('button', { name: '关闭' })
    .click();
  await page.getByRole('combobox', { name: '出血图像' }).selectOption('fill');

  await page.getByRole('button', { name: '导出' }).click();
  summary = page.getByRole('region', { name: '导出摘要' });
  await expect(
    summary.locator('.export-summary-row').filter({ hasText: '未填满出血' }),
  ).toContainText('0 项');
  await expect(summary.locator('.export-summary-row').filter({ hasText: '编码器' })).toContainText(
    'JPEG · 浏览器支持',
  );
  await page.getByRole('spinbutton', { name: '导出 PPI' }).fill('72');
  await expect(
    page.getByRole('region', { name: '导出摘要' }).getByText('578 × 825 px'),
  ).toBeVisible();

  const jpegDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '开始导出' }).click();
  const jpegDownload = await jpegDownloadPromise;
  await expect(page.getByText('已验证 578 × 825 px · 72 PPI · 8-bit')).toBeVisible({
    timeout: 120_000,
  });
  const jpegPath = await jpegDownload.path();
  if (jpegPath === null) throw new Error('JPEG download path unavailable');
  const jpegBytes = new Uint8Array(await readFile(jpegPath));
  expect(readJpegDensity(jpegBytes)).toEqual({
    jfif: { unit: 1, xDensity: 72, yDensity: 72 },
    exif: { resolutionUnit: 2, ppiX: 72, ppiY: 72 },
  });

  await page.getByRole('combobox', { name: '格式' }).selectOption('png');
  const pngDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '开始导出' }).click();
  const pngDownload = await pngDownloadPromise;
  await expect(page.getByText('已验证 578 × 825 px · 72 PPI · 16-bit')).toBeVisible({
    timeout: 120_000,
  });
  const pngPath = await pngDownload.path();
  if (pngPath === null) throw new Error('PNG download path unavailable');
  expect(readPngMetadata(new Uint8Array(await readFile(pngPath)))).toMatchObject({
    width: 578,
    height: 825,
    bitDepth: 16,
    colorType: 2,
    pixelsPerMetreX: 2835,
    pixelsPerMetreY: 2835,
    densityUnit: 1,
  });

  await page.getByRole('combobox', { name: '格式' }).selectOption('tiff');
  const tiffDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '开始导出' }).click();
  const tiffDownload = await tiffDownloadPromise;
  await expect(page.getByText('已验证 578 × 825 px · 72 PPI · 16-bit')).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText('OPFS 临时文件')).toBeVisible();
  const tiffPath = await tiffDownload.path();
  if (tiffPath === null) throw new Error('TIFF download path unavailable');
  const metadata = readClassicTiffMetadata(new Uint8Array(await readFile(tiffPath)));
  expect(metadata).toMatchObject({
    width: 578,
    height: 825,
    bitsPerSample: [16, 16, 16],
    compression: 8,
    photometricInterpretation: 2,
    samplesPerPixel: 3,
    resolutionUnit: 2,
    ppiX: 72,
    ppiY: 72,
  });
  expect(metadata.iccProfile?.byteLength).toBeGreaterThan(0);

  const customOutputProfile = metadata.iccProfile;
  if (customOutputProfile === undefined) throw new Error('TIFF output ICC unavailable');
  await page
    .getByRole('dialog', { name: '导出拼版文件' })
    .locator('.dialog-header')
    .getByRole('button', { name: '关闭' })
    .click();
  await page.getByRole('tab', { name: '导出', exact: true }).click();
  await page.getByRole('button', { name: '导入 ICC 配置' }).click();
  await page.getByLabel('选择要导入的 ICC 配置文件').setInputFiles({
    name: 'verified-output.icc',
    mimeType: 'application/vnd.iccprofile',
    buffer: Buffer.from(customOutputProfile),
  });
  await expect(
    page
      .getByRole('status', { name: '项目状态' })
      .getByText('ICC 已导入并验证：verified-output.icc'),
  ).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('verified-output.icc', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: '导出', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'RGB 输出 ICC' })
    .selectOption({ label: 'verified-output.icc · RGB' });
  const customTiffDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '开始导出' }).click();
  const customTiffDownload = await customTiffDownloadPromise;
  await expect(page.getByText('已验证 578 × 825 px · 72 PPI · 16-bit')).toBeVisible({
    timeout: 120_000,
  });
  const customTiffPath = await customTiffDownload.path();
  if (customTiffPath === null) throw new Error('Custom-profile TIFF path unavailable');
  const customMetadata = readClassicTiffMetadata(new Uint8Array(await readFile(customTiffPath)));
  expect(customMetadata.iccProfile).toEqual(customOutputProfile);

  await page.getByRole('combobox', { name: '格式' }).selectOption('pdf');
  await page.getByRole('combobox', { name: '导出范围' }).selectOption('paper-box');
  await expect(
    page.getByRole('region', { name: '导出摘要' }).getByText('595 × 842 px'),
  ).toBeVisible();
  const pdfDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '开始导出' }).click();
  const pdfDownload = await pdfDownloadPromise;
  await expect(page.getByText('已验证 595 × 842 px · 72 PPI · 8-bit')).toBeVisible({
    timeout: 120_000,
  });
  const pdfPath = await pdfDownload.path();
  if (pdfPath === null) throw new Error('PDF download path unavailable');
  const pdf = await PDFDocument.load(await readFile(pdfPath));
  expect(pdf.getPageCount()).toBe(1);
  expect(pdf.getPage(0).getWidth()).toBeCloseTo((210 / 25.4) * 72, 6);
  expect(pdf.getPage(0).getHeight()).toBeCloseTo((297 / 25.4) * 72, 6);
});
