import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('saves and reopens a complete project package after local cache removal', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.locator('input[accept*="image/jpeg"]').setInputFiles({
    name: 'package-proof.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  });
  await expect(page.getByText('package-proof.png')).toBeVisible({ timeout: 120_000 });

  await page.getByRole('button', { name: '拼版方式' }).click();
  const imposition = page.getByRole('dialog', { name: '固定尺寸拼版' });
  await expect(imposition.getByText('1 个可用资源')).toBeVisible();
  await imposition.getByRole('button', { name: '创建成品' }).click();
  await imposition.getByRole('button', { name: '关闭拼版面板' }).click();
  await expect(page.locator('.item-preview')).toHaveCount(1);

  const packageDownloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '保存项目' }).click();
  const packageDownload = await packageDownloadPromise;
  await expect(
    page.getByRole('status', { name: '项目状态' }).getByText('完整工程包已保存'),
  ).toBeVisible({
    timeout: 120_000,
  });
  expect(packageDownload.suggestedFilename()).toMatch(/\.imposition\.zip$/);
  const packagePath = await packageDownload.path();
  if (packagePath === null) throw new Error('Project package download path unavailable');
  const packageBytes = await readFile(packagePath);

  const session = await page.context().newCDPSession(page);
  await session.send('Storage.clearDataForOrigin', {
    origin: 'http://127.0.0.1:4173',
    storageTypes: 'indexeddb',
  });
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.getByText('package-proof.png')).toHaveCount(0);

  await page.locator('input[accept*=".imposition.zip"]').setInputFiles({
    name: 'reopened.imposition.zip',
    mimeType: 'application/zip',
    buffer: packageBytes,
  });
  await expect(
    page.getByRole('status', { name: '项目状态' }).getByText('完整工程包已打开'),
  ).toBeVisible({
    timeout: 120_000,
  });
  await expect(page.getByText('package-proof.png')).toBeVisible();
  await expect(page.locator('.asset-thumbnail img')).toHaveCount(1);
  await expect(page.locator('.item-preview')).toHaveCount(1);
});
