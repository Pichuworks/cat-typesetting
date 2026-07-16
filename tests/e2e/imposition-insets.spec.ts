import { expect, test } from '@playwright/test';

test('edits, undoes, and restores project Imposition Box insets', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const properties = page.getByRole('region', { name: '属性面板' });
  const top = properties.getByRole('spinbutton', { name: '整版安全余量·上' });
  await top.fill('5');
  await top.blur();

  for (const side of ['上', '右', '下', '左']) {
    await expect(properties.getByRole('spinbutton', { name: `整版安全余量·${side}` })).toHaveValue(
      '5',
    );
  }
  const imposition = page.locator('.imposition-box');
  await expect(imposition).toHaveAttribute('x', '8');
  await expect(imposition).toHaveAttribute('y', '8');
  await expect(imposition).toHaveAttribute('width', '194');
  await expect(imposition).toHaveAttribute('height', '281');

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(properties.getByRole('spinbutton', { name: '整版安全余量·上' })).toHaveValue('0');
  await expect(imposition).toHaveAttribute('width', '204');
  await page.getByRole('button', { name: '重做' }).click();
  await expect(properties.getByRole('spinbutton', { name: '整版安全余量·上' })).toHaveValue('5');

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  const restoredProperties = page.getByRole('region', { name: '属性面板' });
  await expect(restoredProperties.getByRole('spinbutton', { name: '整版安全余量·上' })).toHaveValue(
    '5',
  );
  await expect(page.locator('.imposition-box')).toHaveAttribute('width', '194');
});
