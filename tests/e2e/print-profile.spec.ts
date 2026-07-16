import { expect, test } from '@playwright/test';

test('measures, applies, persists, and restores a feed-relative print profile', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('button', { name: '编辑打印条件' }).click();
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
  await expect(properties.getByText('示例值，可编辑；请按介质和进纸条件实测。')).toHaveCount(0);

  await page.getByRole('button', { name: '导出' }).click();
  const exportDialog = page.getByRole('dialog', { name: '导出拼版文件' });
  await expect(
    exportDialog.locator('.export-summary-row').filter({ hasText: '下游打印建议' }),
  ).toContainText(
    'Epson Print Layout / A4 / 竖向 / 有边距 / Printable Box 栅格画布 / 适合可打印区域',
  );
  await exportDialog.locator('.dialog-header').getByRole('button', { name: '关闭' }).click();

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

test.describe('narrow viewport', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('opens the print-condition editor from the page-properties drawer', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('本地项目已连接')).toBeVisible();

    await page.getByRole('button', { name: '显示属性面板' }).click();
    const properties = page.getByRole('region', { name: '属性面板' });
    await properties.getByRole('button', { name: '编辑打印条件' }).click();
    const dialog = page.getByRole('dialog', { name: '纸张与打印条件' });
    await expect(dialog).toBeVisible();

    const bounds = await dialog.boundingBox();
    if (bounds === null) throw new Error('Print-condition dialog has no layout bounds');
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(360);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(800);
  });
});

test('applies a full-sheet PDF output recipe to the actual export controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  await page.getByRole('button', { name: '纸张与打印条件' }).click();
  const profileDialog = page.getByRole('dialog', { name: '纸张与打印条件' });
  await profileDialog.getByRole('combobox', { name: '输出画布' }).selectOption('full-sheet-pdf');
  await profileDialog.getByRole('button', { name: '保存实测配置' }).click();
  await profileDialog.getByRole('button', { name: '关闭打印条件' }).click();

  await page.getByRole('button', { name: '导出' }).click();
  const exportDialog = page.getByRole('dialog', { name: '导出拼版文件' });
  await expect(exportDialog.getByRole('combobox', { name: '格式' })).toHaveValue('pdf');
  await expect(exportDialog.getByRole('combobox', { name: '导出范围' })).toHaveValue('paper-box');
  await expect(
    exportDialog.locator('.export-summary-row').filter({ hasText: '下游打印建议' }),
  ).toContainText('Paper Box 整页 PDF');
  const consistency = exportDialog
    .locator('.export-summary-row')
    .filter({ hasText: '打印配方一致性' });
  await expect(consistency).toContainText('当前导出与打印配置一致');

  await exportDialog.getByRole('combobox', { name: '导出范围' }).selectOption('printable-box');
  await expect(consistency).toContainText(
    '不一致 · 当前 PDF / Printable Box；配置期望 PDF / Paper Box',
  );
});
