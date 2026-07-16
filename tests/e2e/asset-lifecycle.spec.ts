import { expect, test } from '@playwright/test';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const localProof = {
  name: 'lifecycle-proof.png',
  mimeType: 'image/png',
  buffer: onePixelPng,
};

const deleteOriginalAssetBlobs = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('print-imposition-studio');
        request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction('assets', 'readwrite');
          const store = transaction.objectStore('assets');
          const keys = store.getAllKeys();
          keys.onerror = () => reject(keys.error ?? new Error('Failed to list asset blobs'));
          keys.onsuccess = () => keys.result.forEach((key) => store.delete(key));
          transaction.oncomplete = () => {
            database.close();
            resolve();
          };
          transaction.onerror = () =>
            reject(transaction.error ?? new Error('Asset deletion failed'));
        };
      }),
  );

test('deletes, undoes, detects, and relinks a local image resource', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByLabel('选择导入图片文件').setInputFiles(localProof);
  await expect(page.getByText(localProof.name)).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.asset-thumbnail img')).toHaveCount(1);

  await page.getByRole('button', { name: '拼版方式' }).click();
  await page.getByRole('button', { name: '创建成品' }).click();
  await page.getByRole('button', { name: '自动拼版' }).click();
  await expect(page.locator('.item-preview')).toHaveCount(1);
  await page.getByRole('button', { name: '关闭拼版面板' }).click();

  await page.getByRole('button', { name: `删除资源 ${localProof.name}` }).click();
  await expect(page.getByText(localProof.name)).toHaveCount(0);
  await expect(page.locator('.item-preview')).toHaveCount(0);
  await expect(page.locator('.product-item')).toHaveCount(1);

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.getByText(localProof.name)).toBeVisible();
  await expect(page.locator('.item-preview')).toHaveCount(1);

  await page.waitForTimeout(1_000);
  await deleteOriginalAssetBlobs(page);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.getByText('原始文件缺失')).toBeVisible();
  await expect(page.locator('.asset-thumbnail img')).toHaveCount(0);
  await expect(page.locator('.item-preview')).toHaveCount(0);

  await page.getByRole('button', { name: `重新链接资源 ${localProof.name}` }).click();
  await page.getByLabel('选择重新链接文件').setInputFiles(localProof);
  await expect(page.getByText('原始文件缺失')).toHaveCount(0, { timeout: 120_000 });
  await expect(page.locator('.asset-thumbnail img')).toHaveCount(1);
  await expect(page.locator('.item-preview')).toHaveCount(1);

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.getByText(localProof.name)).toBeVisible();
  await expect(page.getByText('原始文件缺失')).toHaveCount(0);
  await expect(page.locator('.item-preview')).toHaveCount(1);
});
