import { expect, test } from '@playwright/test';

test('edits, undoes, and restores asymmetric product Bleed and Safe insets', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.locator('.item-hit-target').click();
  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('tab', { name: '成品' }).click();

  const bleedTop = properties.getByRole('spinbutton', { name: 'Bleed 出血·上' });
  await bleedTop.fill('3');
  await bleedTop.blur();
  for (const side of ['上', '右', '下', '左']) {
    await expect(properties.getByRole('spinbutton', { name: `Bleed 出血·${side}` })).toHaveValue(
      '3',
    );
  }
  await expect(page.locator('.bleed-box')).toHaveAttribute('width', '106');
  await expect(page.locator('.bleed-box')).toHaveAttribute('height', '154');

  await properties.getByRole('checkbox', { name: 'Safe 安全边距联动四边' }).uncheck();
  const safeLeft = properties.getByRole('spinbutton', { name: 'Safe 安全边距·左' });
  await safeLeft.fill('7');
  await safeLeft.blur();
  await expect(safeLeft).toHaveValue('7');
  await expect(properties.getByRole('spinbutton', { name: 'Safe 安全边距·右' })).toHaveValue('5');
  await expect(page.locator('.safe-box')).toHaveAttribute('width', '88');

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(properties.getByRole('spinbutton', { name: 'Safe 安全边距·左' })).toHaveValue('5');
  await expect(page.locator('.safe-box')).toHaveAttribute('width', '90');
  await page.getByRole('button', { name: '重做' }).click();
  await expect(properties.getByRole('spinbutton', { name: 'Safe 安全边距·左' })).toHaveValue('7');

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.locator('.item-hit-target').click();
  const restoredProperties = page.getByRole('region', { name: '属性面板' });
  await restoredProperties.getByRole('tab', { name: '成品' }).click();
  await expect(restoredProperties.getByRole('spinbutton', { name: 'Bleed 出血·上' })).toHaveValue(
    '3',
  );
  await expect(
    restoredProperties.getByRole('spinbutton', { name: 'Safe 安全边距·左' }),
  ).toHaveValue('7');
});
