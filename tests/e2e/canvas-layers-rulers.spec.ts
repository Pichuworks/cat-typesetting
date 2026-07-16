import { expect, test } from '@playwright/test';

test('scales physical ruler ticks and toggles workspace boundary layers without project history', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const stage = page.locator('.paper-stage');
  const horizontalTen = stage.locator('.ruler--horizontal [data-mm="10"]');
  const verticalTwenty = stage.locator('.ruler--vertical [data-mm="20"]');
  await expect(horizontalTen).toHaveAttribute('data-major', 'true');
  expect(await horizontalTen.evaluate((element) => (element as HTMLElement).style.left)).toBe(
    '20px',
  );
  expect(await verticalTwenty.evaluate((element) => (element as HTMLElement).style.top)).toBe(
    '40px',
  );

  await page.getByRole('button', { name: '放大' }).click();
  await expect(page.getByText('110%')).toBeVisible();
  await expect
    .poll(() => horizontalTen.evaluate((element) => (element as HTMLElement).style.left))
    .toBe('22px');

  for (const [label, selector] of [
    ['Printable', '.printable-box'],
    ['质量区', '.quality-box'],
    ['Imposition', '.imposition-box'],
  ] as const) {
    await expect(page.locator(selector)).toHaveCount(1);
    await page.getByRole('checkbox', { name: label, exact: true }).uncheck();
    await expect(page.locator(selector)).toHaveCount(0);
  }
  await expect(page.getByRole('button', { name: '撤销' })).toBeDisabled();

  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.printable-box')).toHaveCount(1);
  await expect(page.locator('.quality-box')).toHaveCount(1);
  await expect(page.locator('.imposition-box')).toHaveCount(1);
});
