import { expect, test } from '@playwright/test';

test('aligns an automatically selected postcard layout and restores it with one undo', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('combobox', { name: '预留空间' }).selectOption('none');

  await page.getByRole('button', { name: '拼版方式' }).click();
  const dialog = page.getByRole('dialog', { name: '自动拼版' });
  await dialog.getByRole('spinbutton', { name: '数量' }).fill('3');
  await dialog.getByRole('button', { name: '创建成品' }).click();
  await dialog.getByRole('button', { name: '自动拼版' }).click();
  await dialog.getByRole('button', { name: '关闭拼版面板' }).click();

  const arrange = page.getByRole('toolbar', { name: '选区排列' });
  await expect(arrange).toBeVisible();
  const before = await page
    .locator('.trim-box')
    .evaluateAll((elements) => elements.map((element) => Number(element.getAttribute('y'))));
  expect(new Set(before).size).toBeGreaterThan(1);

  await arrange.getByRole('button', { name: '顶部对齐' }).click();
  const aligned = await page
    .locator('.trim-box')
    .evaluateAll((elements) => elements.map((element) => Number(element.getAttribute('y'))));
  expect(new Set(aligned).size).toBe(1);

  await page.getByRole('button', { name: '撤销' }).click();
  await expect
    .poll(() =>
      page
        .locator('.trim-box')
        .evaluateAll((elements) => elements.map((element) => Number(element.getAttribute('y')))),
    )
    .toEqual(before);
});
