import { expect, test } from '@playwright/test';

test('creates, undoes, and restores a mixed Guillotine imposition', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('combobox', { name: '预留空间' }).selectOption('none');

  await page.getByRole('button', { name: '拼版方式' }).click();
  const dialog = page.getByRole('dialog', { name: '自动拼版' });
  await dialog.getByRole('tab', { name: '任意尺寸混拼' }).click();
  await dialog.getByRole('textbox', { name: '组别 1 组别名称' }).fill('明信片');
  await dialog.getByRole('spinbutton', { name: '组别 1 成品宽度' }).fill('100');
  await dialog.getByRole('spinbutton', { name: '组别 1 成品高度' }).fill('148');
  await dialog.getByRole('spinbutton', { name: '组别 1 数量' }).fill('2');
  await dialog.getByRole('textbox', { name: '组别 2 组别名称' }).fill('小卡');
  await dialog.getByRole('spinbutton', { name: '组别 2 成品宽度' }).fill('50');
  await dialog.getByRole('spinbutton', { name: '组别 2 成品高度' }).fill('70');
  await dialog.getByRole('spinbutton', { name: '组别 2 数量' }).fill('4');
  await dialog.getByRole('spinbutton', { name: '成品间距' }).fill('0');
  await dialog.getByRole('button', { name: '计算并应用' }).click();

  await expect(page.locator('.product-item')).toHaveCount(6);
  await expect(dialog.getByText('已使用 Guillotine 裁切效率策略放置 6 个成品。')).toBeVisible();
  await expect(dialog.getByRole('heading', { name: '裁切顺序' })).toBeVisible();
  await dialog.getByRole('button', { name: '关闭拼版面板' }).click();

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.locator('.product-item')).toHaveCount(1);
  await page.getByRole('button', { name: '重做' }).click();
  await expect(page.locator('.product-item')).toHaveCount(6);

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.product-item')).toHaveCount(6);
  await page.getByRole('button', { name: '拼版方式' }).click();
  await expect(page.getByRole('tab', { name: '任意尺寸混拼' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('spinbutton', { name: '组别 2 数量' })).toHaveValue('4');
});

test('shows a two-cut Guillotine channel plan for a nonzero gap', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('combobox', { name: '预留空间' }).selectOption('none');
  await page.getByRole('button', { name: '拼版方式' }).click();
  const dialog = page.getByRole('dialog', { name: '自动拼版' });
  await dialog.getByRole('tab', { name: '任意尺寸混拼' }).click();
  await dialog.getByRole('spinbutton', { name: '组别 1 成品宽度' }).fill('89');
  await dialog.getByRole('spinbutton', { name: '组别 1 成品高度' }).fill('127');
  await dialog.getByRole('spinbutton', { name: '组别 1 数量' }).fill('2');
  await dialog.getByRole('button', { name: '删除组别 2' }).click();
  await dialog.getByRole('spinbutton', { name: '成品间距' }).fill('3');
  await dialog.getByRole('button', { name: '计算并应用' }).click();

  await expect(dialog.getByText(/每个分割位置移除 3\.00 mm 裁切通道/)).toBeVisible();
  await expect(dialog.getByText(/移除 3\.0 mm 裁切通道/).first()).toBeVisible();
  await expect(dialog.getByText(/不能生成共刀/)).toHaveCount(0);
});
