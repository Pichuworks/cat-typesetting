import { expect, test } from '@playwright/test';

test('discloses and restores the actual Trim size of an explicitly scaled A5 layout', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByRole('combobox', { name: '预留空间' }).selectOption('none');
  await page.getByRole('button', { name: '拼版方式' }).click();
  let dialog = page.getByRole('dialog', { name: '自动拼版' });
  await dialog.getByRole('spinbutton', { name: '成品宽度' }).fill('148');
  await dialog.getByRole('spinbutton', { name: '成品高度' }).fill('210');
  await dialog.getByRole('spinbutton', { name: '数量' }).fill('2');
  await dialog.getByRole('spinbutton', { name: '成品间距' }).fill('0');
  await dialog.getByRole('checkbox', { name: '允许等比例缩小' }).check();
  await dialog.getByRole('button', { name: '创建成品' }).click();
  await dialog.getByRole('button', { name: '自动拼版' }).click();

  const metrics = dialog.locator('.layout-metrics');
  await expect(metrics.locator('div').filter({ hasText: '请求成品尺寸' })).toContainText(
    '148.00 × 210.00 mm',
  );
  await expect(metrics.locator('div').filter({ hasText: '实际缩放率' })).toContainText('97.14%');
  await expect(metrics.locator('div').filter({ hasText: '实际成品尺寸' })).toContainText(
    '143.77 × 204.00 mm',
  );
  await expect(dialog.getByText(/实际成品尺寸约 143\.77 × 204\.00 mm/)).toBeVisible();
  await expect(page.locator('.trim-box')).toHaveCount(2);
  const trimSizes = await page.locator('.trim-box').evaluateAll((elements) =>
    elements.map((element) => ({
      width: Number(element.getAttribute('width')),
      height: Number(element.getAttribute('height')),
    })),
  );
  for (const trim of trimSizes) {
    expect(trim.width).toBeCloseTo(204, 8);
    expect(trim.height).toBeCloseTo((148 * 204) / 210, 8);
  }

  await dialog.getByRole('button', { name: '关闭拼版面板' }).click();
  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.trim-box')).toHaveCount(2);
  await page.getByRole('button', { name: '拼版方式' }).click();
  dialog = page.getByRole('dialog', { name: '自动拼版' });
  await expect(dialog.getByRole('spinbutton', { name: '成品宽度' })).toHaveValue('148');
  await expect(dialog.getByRole('spinbutton', { name: '成品高度' })).toHaveValue('210');
  await expect(dialog.getByRole('checkbox', { name: '允许等比例缩小' })).toBeChecked();
});
