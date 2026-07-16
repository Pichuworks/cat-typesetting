import { expect, test } from '@playwright/test';

test('solves and restores an explicit independent cutting channel', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByRole('button', { name: '拼版方式' }).click();
  let dialog = page.getByRole('dialog', { name: '自动拼版' });

  await dialog.getByRole('spinbutton', { name: '成品宽度' }).fill('50');
  await dialog.getByRole('spinbutton', { name: '成品高度' }).fill('70');
  await dialog.getByRole('spinbutton', { name: '数量' }).fill('2');
  await dialog.getByRole('spinbutton', { name: '出血' }).fill('2');
  await dialog.getByRole('spinbutton', { name: '成品间距' }).fill('1');
  await dialog
    .getByRole('combobox', { name: '间距与裁切策略' })
    .selectOption('independent-channel');
  await dialog.getByRole('spinbutton', { name: '裁切通道宽度' }).fill('3');
  await expect(dialog.getByText(/Trim 间距从 1\.00 mm 提升为 7\.00 mm/)).toBeVisible();

  await dialog.getByRole('button', { name: '创建成品' }).click();
  await dialog.getByRole('button', { name: '自动拼版' }).click();
  await expect(page.locator('.trim-box')).toHaveCount(2);
  const trimGapMm = await page.locator('.trim-box').evaluateAll((elements) => {
    const rects = elements.map((element) => ({
      x: Number(element.getAttribute('x')),
      y: Number(element.getAttribute('y')),
      width: Number(element.getAttribute('width')),
      height: Number(element.getAttribute('height')),
    }));
    const [first, second] = rects;
    if (first === undefined || second === undefined) throw new Error('Expected two Trim boxes');
    const horizontal = Math.max(
      second.x - (first.x + first.width),
      first.x - (second.x + second.width),
    );
    const vertical = Math.max(
      second.y - (first.y + first.height),
      first.y - (second.y + second.height),
    );
    return Math.max(horizontal, vertical);
  });
  expect(trimGapMm).toBeCloseTo(7, 8);

  await dialog.getByRole('button', { name: '关闭拼版面板' }).click();
  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.trim-box')).toHaveCount(2);
  await page.getByRole('button', { name: '拼版方式' }).click();
  dialog = page.getByRole('dialog', { name: '自动拼版' });
  await expect(dialog.getByRole('combobox', { name: '间距与裁切策略' })).toHaveValue(
    'independent-channel',
  );
  await expect(dialog.getByRole('spinbutton', { name: '成品间距' })).toHaveValue('7');
  await expect(dialog.getByRole('spinbutton', { name: '裁切通道宽度' })).toHaveValue('3');
});
