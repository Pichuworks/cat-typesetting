import { expect, test } from '@playwright/test';

test('keeps every production boundary control available in a narrow workspace', async ({
  page,
}) => {
  await page.setViewportSize({ width: 600, height: 900 });
  await page.goto('/');

  for (const name of [
    '纸张与打印条件',
    '拼版方式',
    '新建项目',
    '打开工程文件',
    '保存完整工程包',
    '导出',
    '帮助',
  ]) {
    await expect(page.getByRole('button', { name })).toBeVisible();
  }

  for (const name of [
    'Printable',
    '质量区',
    'Imposition',
    'Trim',
    'Bleed',
    'Safe',
    '裁切标记',
    '辅助线',
    '吸附',
  ]) {
    await expect(page.getByRole('checkbox', { name })).toBeVisible();
  }
  await expect(page.getByRole('spinbutton', { name: '微调步长' })).toBeVisible();

  const toolbar = page.locator('.canvas-toolbar');
  const controlsFit = await toolbar.evaluate((element) =>
    [...element.querySelectorAll('.layer-toggles label')].every((label) => {
      const toolbarRect = element.getBoundingClientRect();
      const labelRect = label.getBoundingClientRect();
      return labelRect.left >= toolbarRect.left && labelRect.right <= toolbarRect.right;
    }),
  );
  expect(controlsFit).toBe(true);

  const projectToolbar = page.getByRole('toolbar', { name: '项目工具栏' });
  const projectCommandsFit = await projectToolbar.evaluate((element) =>
    [...element.querySelectorAll('button')].every((button) => {
      const toolbarRect = element.getBoundingClientRect();
      const buttonRect = button.getBoundingClientRect();
      return buttonRect.left >= toolbarRect.left && buttonRect.right <= toolbarRect.right;
    }),
  );
  expect(projectCommandsFit).toBe(true);
});
