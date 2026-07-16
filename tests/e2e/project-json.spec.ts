import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('opens lightweight project JSON with explicit relinking after local resources are removed', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  const localImage = {
    name: 'json-proof.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  };
  await page.getByLabel('选择导入图片文件').setInputFiles(localImage);
  await expect(page.getByText(localImage.name)).toBeVisible({ timeout: 120_000 });

  await page.getByRole('button', { name: '拼版方式' }).click();
  const imposition = page.getByRole('dialog', { name: '自动拼版' });
  await expect(imposition.getByText('1 个可用资源')).toBeVisible();
  await imposition.getByRole('button', { name: '创建成品' }).click();
  await imposition.getByRole('button', { name: '关闭拼版面板' }).click();
  await expect(page.locator('.item-preview')).toHaveCount(1);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: '保存轻量工程 JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.imposition\.json$/);
  const downloadPath = await download.path();
  if (downloadPath === null) throw new Error('Lightweight project download path unavailable');
  const projectBytes = await readFile(downloadPath);

  const session = await page.context().newCDPSession(page);
  await session.send('Storage.clearDataForOrigin', {
    origin: 'http://127.0.0.1:4173',
    storageTypes: 'indexeddb',
  });
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.getByLabel('选择工程文件').setInputFiles({
    name: 'reopened.imposition.json',
    mimeType: 'application/json',
    buffer: projectBytes,
  });
  await expect(page.getByText('原始文件缺失')).toBeVisible();
  await expect(page.getByText(/轻量工程 JSON 已打开；1 个图片资源/)).toBeVisible();
  await expect(page.locator('.item-preview')).toHaveCount(0);

  await page.getByRole('button', { name: `重新链接资源 ${localImage.name}` }).click();
  await page.getByLabel('选择重新链接文件').setInputFiles(localImage);
  await expect(page.getByText('原始文件缺失')).toHaveCount(0, { timeout: 120_000 });
  await expect(page.locator('.item-preview')).toHaveCount(1);
});
