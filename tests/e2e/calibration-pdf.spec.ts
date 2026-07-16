import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

test('downloads an exact full-sheet printer calibration PDF', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByRole('button', { name: '纸张与打印条件' }).click();
  const dialog = page.getByRole('dialog', { name: '纸张与打印条件' });

  const downloadPromise = page.waitForEvent('download');
  await dialog.getByRole('button', { name: '下载校准页 PDF' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe('Epson P708 _ A4 _ 示例值-calibration.pdf');
  await expect(dialog.getByRole('status')).toContainText('校准页已生成 · 横纵量距基准 100.00 mm');

  const path = await download.path();
  if (path === null) throw new Error('Calibration PDF download path unavailable');
  const document = await PDFDocument.load(await readFile(path));
  expect(document.getPageCount()).toBe(1);
  expect(document.getTitle()).toBe('Print Calibration Sheet');
  expect(document.getSubject()).toContain('offset and scale');
  expect(document.getPage(0).getWidth()).toBeCloseTo((210 / 25.4) * 72, 6);
  expect(document.getPage(0).getHeight()).toBeCloseTo((297 / 25.4) * 72, 6);
});
