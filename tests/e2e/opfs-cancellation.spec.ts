import { expect, test } from '@playwright/test';

const grayAlphaPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

test('cancels a high-resolution TIFF worker and removes partial OPFS output', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByLabel('选择导入图片文件').setInputFiles({
    name: 'cancel-proof.png',
    mimeType: 'image/png',
    buffer: grayAlphaPng,
  });
  await expect(page.getByText('cancel-proof.png')).toBeVisible({ timeout: 120_000 });

  await page.getByRole('button', { name: '拼版方式' }).click();
  const imposition = page.getByRole('dialog', { name: '自动拼版' });
  await imposition.getByRole('button', { name: '创建成品' }).click();
  await imposition.getByRole('button', { name: '自动拼版' }).click();
  await imposition.getByRole('button', { name: '关闭拼版面板' }).click();

  await page.getByRole('button', { name: '导出' }).click();
  await page.getByRole('combobox', { name: '格式' }).selectOption('tiff');
  await page.getByRole('spinbutton', { name: '导出 PPI' }).fill('600');
  await page.getByRole('button', { name: '开始导出' }).click();
  await expect(page.getByText(/正在编码 TIFF|编码中/)).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: '取消导出' }).click();
  await expect(page.getByText('导出已取消')).toBeVisible();

  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const root = await navigator.storage.getDirectory();
          const names: string[] = [];
          for await (const name of root.keys()) {
            if (name.startsWith('print-imposition-')) names.push(name);
          }
          return names;
        }),
      { timeout: 25_000 },
    )
    .toEqual([]);
});
