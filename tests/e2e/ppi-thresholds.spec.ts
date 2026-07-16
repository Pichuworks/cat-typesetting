import { expect, test } from '@playwright/test';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const lowPpiSummary = (page: import('@playwright/test').Page) =>
  page
    .getByRole('region', { name: '导出摘要' })
    .locator('.export-summary-row')
    .filter({ hasText: '低有效 PPI 图片' });

test('configures effective-PPI thresholds for item labels, export preflight, undo, and recovery', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByLabel('选择导入图片文件').setInputFiles({
    name: 'threshold-proof.png',
    mimeType: 'image/png',
    buffer: onePixelPng,
  });
  await expect(page.getByText('threshold-proof.png')).toBeVisible({ timeout: 120_000 });

  await page.locator('.item-hit-target').click();
  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('tab', { name: '成品' }).click();
  await properties.getByRole('combobox', { name: '图片资源' }).selectOption({
    label: 'threshold-proof.png',
  });
  const safeTop = properties.getByRole('spinbutton', { name: 'Safe 安全边距·上' });
  await safeTop.fill('0');
  await safeTop.blur();
  await properties.getByRole('checkbox', { name: '锁定宽高比' }).uncheck();
  for (const label of ['宽度', '高度']) {
    const input = properties.getByRole('spinbutton', { name: label, exact: true });
    await input.fill('1');
    await input.blur();
  }
  await expect(properties.getByText(/25\.4 × 25\.4 PPI · 警告/)).toBeVisible();

  await page.getByRole('button', { name: '导出' }).click();
  const dialog = page.getByRole('dialog', { name: '导出拼版文件' });
  await expect(lowPpiSummary(page)).toContainText('1 项');
  for (const [label, value] of [
    ['较低起点', '10'],
    ['正常起点', '20'],
    ['高精度起点', '30'],
  ] as const) {
    const input = dialog.getByRole('spinbutton', { name: label });
    await input.fill(value);
    await input.blur();
  }
  await expect(lowPpiSummary(page)).toContainText('0 项');
  await dialog.locator('.dialog-header').getByRole('button', { name: '关闭' }).click();
  await expect(properties.getByText(/25\.4 × 25\.4 PPI · 正常/)).toBeVisible();

  for (let index = 0; index < 3; index += 1) {
    await page.getByRole('button', { name: '撤销' }).click();
  }
  await expect(properties.getByText(/25\.4 × 25\.4 PPI · 警告/)).toBeVisible();
  for (let index = 0; index < 3; index += 1) {
    await page.getByRole('button', { name: '重做' }).click();
  }
  await expect(properties.getByText(/25\.4 × 25\.4 PPI · 正常/)).toBeVisible();

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByRole('button', { name: '导出' }).click();
  await expect(page.getByRole('spinbutton', { name: '高精度起点' })).toHaveValue('30');
  await expect(page.getByRole('spinbutton', { name: '正常起点' })).toHaveValue('20');
  await expect(page.getByRole('spinbutton', { name: '较低起点' })).toHaveValue('10');
  await expect(lowPpiSummary(page)).toContainText('0 项');
});
