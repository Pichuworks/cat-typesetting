import { expect, test } from 'vitest';
import { cropMarkPixelBounds, pixelBoundsIntersect } from './crop-mark-pixels';

test('matches the raster rectangle for odd and even butt-cap strokes', () => {
  expect(
    cropMarkPixelBounds({
      axis: 'vertical',
      startPx: { x: 10.5, y: 4 },
      endPx: { x: 10.5, y: 14 },
      strokePx: 1,
    }),
  ).toEqual({ left: 10, top: 4, right: 11, bottom: 14, width: 1, height: 10 });
  expect(
    cropMarkPixelBounds({
      axis: 'horizontal',
      startPx: { x: 3, y: 8 },
      endPx: { x: 13, y: 8 },
      strokePx: 2,
    }),
  ).toEqual({ left: 3, top: 7, right: 13, bottom: 9, width: 10, height: 2 });
});

test('treats touching pixel bounds as non-overlapping', () => {
  const first = { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 };
  expect(
    pixelBoundsIntersect(first, {
      left: 10,
      top: 0,
      right: 20,
      bottom: 10,
      width: 10,
      height: 10,
    }),
  ).toBe(false);
  expect(
    pixelBoundsIntersect(first, {
      left: 9,
      top: 0,
      right: 20,
      bottom: 10,
      width: 11,
      height: 10,
    }),
  ).toBe(true);
});
