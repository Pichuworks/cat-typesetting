import { PDFDocument } from 'pdf-lib';
import { expect, test } from 'vitest';
import { mmToPt } from '@/geometry/units';
import { encodePdfPage } from './pdf-encoder';

const onePixelPng = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  ),
  (character) => character.charCodeAt(0),
);

test('embeds one raster on an exact millimetre PDF page', async () => {
  const result = await encodePdfPage({
    pngBytes: onePixelPng,
    widthMm: 204,
    heightMm: 291,
    expectedWidthPx: 1,
    expectedHeightPx: 1,
  });
  const document = await PDFDocument.load(result.bytes);
  expect(document.getPageCount()).toBe(1);
  const page = document.getPage(0);
  expect(page.getWidth()).toBeCloseTo(mmToPt(204), 6);
  expect(page.getHeight()).toBeCloseTo(mmToPt(291), 6);
  expect(result).toMatchObject({ embeddedWidthPx: 1, embeddedHeightPx: 1 });
});

test('rejects a raster whose pixel dimensions do not match RenderPlan', async () => {
  await expect(
    encodePdfPage({
      pngBytes: onePixelPng,
      widthMm: 210,
      heightMm: 297,
      expectedWidthPx: 2,
      expectedHeightPx: 1,
    }),
  ).rejects.toThrow('PDF raster dimensions');
});
