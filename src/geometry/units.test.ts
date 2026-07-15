import { describe, expect, test } from 'vitest';
import { mmToPt, mmToPx, ptToMm, pxToMm, rectMmToPixelBounds } from './units';

describe('physical unit conversions', () => {
  test('converts millimetres, pixels, and points without changing the authority', () => {
    expect(mmToPx(25.4, 600)).toBeCloseTo(600, 12);
    expect(pxToMm(600, 600)).toBeCloseTo(25.4, 12);
    expect(mmToPt(25.4)).toBeCloseTo(72, 12);
    expect(ptToMm(72)).toBeCloseTo(25.4, 12);
  });

  test('rounds every rectangle boundary independently', () => {
    expect(rectMmToPixelBounds({ x: 0.1, y: 0.1, width: 0.1, height: 0.1 }, 600)).toEqual({
      left: 2,
      top: 2,
      right: 5,
      bottom: 5,
      width: 3,
      height: 3,
    });
  });

  test('produces the expected P708 A4 printable raster at 600 PPI', () => {
    expect(rectMmToPixelBounds({ x: 0, y: 0, width: 204, height: 291 }, 600)).toEqual({
      left: 0,
      top: 0,
      right: 4819,
      bottom: 6874,
      width: 4819,
      height: 6874,
    });
  });
});
