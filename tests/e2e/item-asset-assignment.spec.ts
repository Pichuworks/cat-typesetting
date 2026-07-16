import { expect, test, type Locator } from '@playwright/test';

const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const dragAssetToProduct = async (source: Locator, target: Locator) => {
  const targetHandle = await target.elementHandle();
  if (targetHandle === null) throw new Error('Product drop target is missing');
  await source.evaluate((sourceElement, targetElement) => {
    if (!(targetElement instanceof Element)) throw new Error('Product drop target is invalid');
    const dataTransfer = new DataTransfer();
    const dispatch = (element: Element, type: string) =>
      element.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer }));
    dispatch(sourceElement, 'dragstart');
    dispatch(targetElement, 'dragenter');
    dispatch(targetElement, 'dragover');
    dispatch(targetElement, 'drop');
    dispatch(sourceElement, 'dragend');
  }, targetHandle);
};

test('assigns, replaces, clears, undoes, and restores product image content', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByLabel('选择导入图片文件').setInputFiles([
    { name: 'assignment-one.png', mimeType: 'image/png', buffer: onePixelPng },
    { name: 'assignment-two.png', mimeType: 'image/png', buffer: onePixelPng },
  ]);
  await expect(page.getByText('assignment-one.png')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('assignment-two.png')).toBeVisible({ timeout: 120_000 });

  const product = page.locator('.product-item').first();
  const productionGeometry = async () =>
    product.evaluate((element) => {
      const attributes = (selector: string) => {
        const target = element.querySelector(selector);
        if (target === null) return null;
        return ['x', 'y', 'width', 'height'].map((name) => target.getAttribute(name));
      };
      return {
        trim: attributes('.trim-box'),
        bleed: attributes('.bleed-box'),
        safe: attributes('.safe-box'),
        marks: [...document.querySelectorAll('.crop-mark')].map((mark) =>
          ['x1', 'y1', 'x2', 'y2'].map((name) => mark.getAttribute(name)),
        ),
      };
    });
  const before = await productionGeometry();
  const firstAsset = page.getByTestId(/asset-/).filter({ hasText: 'assignment-one.png' });
  await dragAssetToProduct(firstAsset, product);
  await expect(product.locator('.item-preview')).toHaveCount(1);
  expect(await productionGeometry()).toEqual(before);

  const properties = page.getByRole('region', { name: '属性面板' });
  await properties.getByRole('tab', { name: '成品' }).click();
  const resource = properties.getByRole('combobox', { name: '图片资源' });
  await expect(resource.locator('option:checked')).toHaveText('assignment-one.png');
  await resource.selectOption({ label: 'assignment-two.png' });
  await expect(resource.locator('option:checked')).toHaveText('assignment-two.png');
  expect(await productionGeometry()).toEqual(before);

  await page.getByRole('button', { name: '撤销' }).click();
  await expect(resource.locator('option:checked')).toHaveText('assignment-one.png');
  await resource.selectOption({ label: '保持空白' });
  await expect(product.locator('.item-preview')).toHaveCount(0);
  await page.getByRole('button', { name: '撤销' }).click();
  await expect(product.locator('.item-preview')).toHaveCount(1);
  expect(await productionGeometry()).toEqual(before);

  await page.waitForTimeout(1_000);
  await page.reload();
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await expect(page.locator('.product-item .item-preview')).toHaveCount(1);
  await page.locator('.product-item').first().click();
  await page.getByRole('tab', { name: '成品' }).click();
  await expect(
    page.getByRole('combobox', { name: '图片资源' }).locator('option:checked'),
  ).toHaveText('assignment-one.png');
});
