import { expect, test } from '@playwright/test';

test('measures, applies, persists, and restores a feed-relative print profile', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.getByRole('button', { name: '纸张与打印条件' }).click();
  let dialog = page.getByRole('dialog', { name: '纸张与打印条件' });
  await expect(dialog.getByRole('combobox', { name: '配置库' })).toHaveValue(
    'factory:epson-p708-a4-example',
  );

  const hardInsets = dialog.getByRole('group', { name: '机械硬边距（进纸相对）' });
  await hardInsets.getByRole('spinbutton', { name: '前端 Leading' }).fill('4');
  await hardInsets.getByRole('spinbutton', { name: '前端 Leading' }).blur();
  await expect(dialog.getByRole('region', { name: '换算 Printable Box' })).toContainText(
    '204 × 290 mm',
  );
  await expect(dialog.getByRole('region', { name: '换算 Printable Box' })).toContainText(
    '4 / 3 / 3 / 3 mm',
  );

  await dialog.getByRole('button', { name: '保存实测配置' }).click();
  await expect(dialog.getByRole('status')).toContainText('实测配置已保存并应用');
  await expect(
    page.getByRole('status', { name: '项目状态' }).getByText('Printable Box · 204 × 290 mm'),
  ).toBeVisible();
  await dialog.getByRole('button', { name: '关闭打印条件' }).click();

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(
    page.getByRole('status', { name: '项目状态' }).getByText('Printable Box · 204 × 290 mm'),
  ).toBeVisible();

  await page.getByRole('button', { name: '纸张与打印条件' }).click();
  dialog = page.getByRole('dialog', { name: '纸张与打印条件' });
  await expect(dialog.getByRole('combobox', { name: '配置库' })).toHaveValue(/^saved:/);
  await expect(
    dialog.getByRole('option', { name: 'Epson P708 / A4 / 示例值 副本' }),
  ).toBeAttached();
});
