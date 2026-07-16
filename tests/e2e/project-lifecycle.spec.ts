import { expect, test } from '@playwright/test';

test('renames, cancels replacement, creates, and restores a named project', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  const title = page.locator('.brand-lockup p');
  const properties = page.getByRole('region', { name: '属性面板' });
  const projectName = properties.getByRole('textbox', { name: '项目名称' });

  await projectName.fill('夏季明信片批次');
  await projectName.blur();
  await expect(title).toHaveText('夏季明信片批次');
  await page.getByRole('button', { name: '放大' }).click();
  await page.keyboard.press('Control+z');
  await expect(title).toHaveText('未命名拼版');
  await page.keyboard.press('Control+Shift+z');
  await expect(title).toHaveText('夏季明信片批次');

  await page.locator('.item-hit-target').click();
  await properties.getByRole('tab', { name: '成品' }).click();
  await properties.getByRole('button', { name: '复制成品' }).click();
  await expect(page.locator('.product-item')).toHaveCount(2);

  await page.getByRole('button', { name: '新建项目' }).click();
  let dialog = page.getByRole('dialog', { name: '新建项目' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: '取消' }).click();
  await expect(page.locator('.product-item')).toHaveCount(2);
  await expect(title).toHaveText('夏季明信片批次');

  await page.getByRole('button', { name: '新建项目' }).click();
  dialog = page.getByRole('dialog', { name: '新建项目' });
  await dialog.getByRole('textbox', { name: '项目名称' }).fill('客户重印模板');
  await dialog.getByRole('button', { name: '创建项目' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(title).toHaveText('客户重印模板');
  await expect(page.locator('.product-item')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '撤销' })).toBeDisabled();

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(title).toHaveText('客户重印模板');
  await expect(page.getByRole('textbox', { name: '项目名称' })).toHaveValue('客户重印模板');
});
