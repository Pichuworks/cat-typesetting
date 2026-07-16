import { expect, test } from '@playwright/test';

test('rotates asymmetric product sides, undoes, redoes, and restores the result', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.locator('.item-hit-target').click();

  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('tab', { name: '成品' }).click();
  await properties.getByRole('checkbox', { name: 'Bleed 出血联动四边' }).uncheck();
  await properties.getByRole('checkbox', { name: 'Safe 安全边距联动四边' }).uncheck();

  for (const [name, value] of [
    ['Bleed 出血·上', '1'],
    ['Bleed 出血·右', '2'],
    ['Bleed 出血·下', '3'],
    ['Bleed 出血·左', '4'],
    ['Safe 安全边距·上', '5'],
    ['Safe 安全边距·右', '6'],
    ['Safe 安全边距·下', '7'],
    ['Safe 安全边距·左', '8'],
  ] as const) {
    const input = properties.getByRole('spinbutton', { name });
    await input.fill(value);
    await input.blur();
  }

  await properties.getByRole('button', { name: '成品旋转 90°' }).click();
  await expect(page.locator('.trim-box')).toHaveAttribute('width', '148');
  await expect(page.locator('.trim-box')).toHaveAttribute('height', '100');
  for (const [name, value] of [
    ['Bleed 出血·上', '4'],
    ['Bleed 出血·右', '1'],
    ['Bleed 出血·下', '2'],
    ['Bleed 出血·左', '3'],
    ['Safe 安全边距·上', '8'],
    ['Safe 安全边距·右', '5'],
    ['Safe 安全边距·下', '6'],
    ['Safe 安全边距·左', '7'],
  ] as const) {
    await expect(properties.getByRole('spinbutton', { name })).toHaveValue(value);
  }

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(page.locator('.trim-box')).toHaveAttribute('width', '100');
  await expect(properties.getByRole('spinbutton', { name: 'Bleed 出血·上' })).toHaveValue('1');
  await page.getByRole('button', { name: '重做' }).click();
  await expect(page.locator('.trim-box')).toHaveAttribute('width', '148');

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.trim-box')).toHaveAttribute('width', '148');
  await page.locator('.item-hit-target').click();
  const restored = page.getByRole('region', { name: '属性面板' });
  await restored.getByRole('tab', { name: '成品' }).click();
  await expect(restored.getByRole('spinbutton', { name: 'Safe 安全边距·上' })).toHaveValue('8');
});
