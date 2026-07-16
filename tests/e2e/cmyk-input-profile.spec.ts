import { expect, test } from '@playwright/test';

const makeUntaggedCmykTiff = () => {
  const entryCount = 10;
  const ifdOffset = 8;
  const bitsOffset = ifdOffset + 2 + entryCount * 12 + 4;
  const pixelsOffset = bitsOffset + 8;
  const bytes = new Uint8Array(pixelsOffset + 4);
  const view = new DataView(bytes.buffer);
  bytes.set([0x49, 0x49]);
  view.setUint16(2, 42, true);
  view.setUint32(4, ifdOffset, true);
  view.setUint16(ifdOffset, entryCount, true);

  let cursor = ifdOffset + 2;
  const entry = (tag: number, type: number, count: number, value: number) => {
    view.setUint16(cursor, tag, true);
    view.setUint16(cursor + 2, type, true);
    view.setUint32(cursor + 4, count, true);
    if (type === 3 && count === 1) view.setUint16(cursor + 8, value, true);
    else view.setUint32(cursor + 8, value, true);
    cursor += 12;
  };
  entry(256, 4, 1, 1);
  entry(257, 4, 1, 1);
  entry(258, 3, 4, bitsOffset);
  entry(259, 3, 1, 1);
  entry(262, 3, 1, 5);
  entry(273, 4, 1, pixelsOffset);
  entry(277, 3, 1, 4);
  entry(278, 4, 1, 1);
  entry(279, 4, 1, 4);
  entry(284, 3, 1, 1);
  view.setUint32(cursor, 0, true);
  for (let index = 0; index < 4; index += 1) view.setUint16(bitsOffset + index * 2, 8, true);
  bytes.set([0, 255, 255, 0], pixelsOffset);
  return bytes;
};

test('marks an untagged CMYK TIFF as requiring an assigned CMYK input ICC', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('本地项目已连接')).toBeVisible();
  await page.getByLabel('选择导入图片文件').setInputFiles({
    name: 'untagged-cmyk.tif',
    mimeType: 'image/tiff',
    buffer: Buffer.from(makeUntaggedCmykTiff()),
  });

  await expect(page.getByText('untagged-cmyk.tif')).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText('1 × 1 px · 8-bit CMYK')).toBeVisible();
  const inputProfile = page.getByRole('combobox', { name: 'untagged-cmyk.tif 的输入 ICC' });
  await expect(inputProfile).toHaveValue('');
  await expect(inputProfile.getByRole('option', { name: '需要指定 CMYK ICC' })).toBeAttached();
});
