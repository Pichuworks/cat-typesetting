import { expect, test } from '@playwright/test';

test('edits, undoes, and restores physical crop-mark settings', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  const properties = page.getByRole('region', { name: '属性面板' });
  await expect(properties.getByRole('heading', { name: '裁切标记' })).toBeVisible();
  await expect(page.locator('[data-layer="crop-marks"] line')).toHaveCount(8);

  const length = properties.getByRole('spinbutton', { name: '标记长度' });
  await length.fill('7.5');
  await length.blur();
  await expect(length).toHaveValue('7.5');

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(length).toHaveValue('5');
  await page.getByRole('button', { name: '重做' }).click();
  await expect(length).toHaveValue('7.5');

  await properties.getByRole('checkbox', { name: '启用裁切标记' }).uncheck();
  await expect(page.locator('[data-layer="crop-marks"] line')).toHaveCount(0);
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.locator('[data-layer="crop-marks"] line')).toHaveCount(8);

  await properties.getByRole('combobox', { name: '标记策略' }).selectOption('per-item');
  await properties.getByRole('combobox', { name: '线型' }).selectOption('double');
  await properties.getByRole('combobox', { name: '预留空间' }).selectOption('manual');
  await expect(
    properties.getByText('1 个成品至少一侧未设置出血，对应的 Bleed 双线与 Trim 线重合。'),
  ).toBeVisible();
  await expect(page.locator('[data-layer="crop-marks"] line')).toHaveCount(8);

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  const restoredProperties = page.getByRole('region', { name: '属性面板' });
  await expect(restoredProperties.getByRole('spinbutton', { name: '标记长度' })).toHaveValue('7.5');
  await expect(restoredProperties.getByRole('combobox', { name: '标记策略' })).toHaveValue(
    'per-item',
  );
  await expect(restoredProperties.getByRole('combobox', { name: '线型' })).toHaveValue('double');
  await expect(restoredProperties.getByRole('combobox', { name: '预留空间' })).toHaveValue(
    'manual',
  );
});
