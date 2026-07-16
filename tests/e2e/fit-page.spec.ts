import { expect, test } from '@playwright/test';

test('fits the complete Paper Box inside the measured canvas viewport', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();

  const stage = page.locator('.paper-stage');
  const initialWidth = await stage.evaluate((element) => element.getBoundingClientRect().width);
  await page.getByRole('button', { name: '放大' }).click();
  await page.getByRole('button', { name: '放大' }).click();
  await expect
    .poll(() => stage.evaluate((element) => element.getBoundingClientRect().width))
    .toBeGreaterThan(initialWidth);

  await page.getByRole('button', { name: '适合页面' }).click();
  const geometry = await page.locator('.canvas-viewport').evaluate((viewport) => {
    const paper = viewport.querySelector('.paper-stage');
    if (!(paper instanceof HTMLElement)) throw new Error('Paper stage is missing');
    const viewportRect = viewport.getBoundingClientRect();
    const paperRect = paper.getBoundingClientRect();
    return {
      viewport: {
        left: viewportRect.left,
        top: viewportRect.top,
        right: viewportRect.right,
        bottom: viewportRect.bottom,
      },
      paper: {
        left: paperRect.left,
        top: paperRect.top,
        right: paperRect.right,
        bottom: paperRect.bottom,
      },
    };
  });

  expect(geometry.paper.left).toBeGreaterThanOrEqual(geometry.viewport.left + 31.5);
  expect(geometry.paper.right).toBeLessThanOrEqual(geometry.viewport.right - 31.5);
  expect(geometry.paper.top).toBeGreaterThanOrEqual(geometry.viewport.top + 63.5);
  expect(geometry.paper.bottom).toBeLessThanOrEqual(geometry.viewport.bottom - 53.5);
});
