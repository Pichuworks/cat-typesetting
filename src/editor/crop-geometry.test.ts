import { describe, expect, test } from 'vitest';
import {
  fitCropSourcePreviewMm,
  normalizedCropRectMm,
  resizeNormalizedCropFromCorner,
  translateNormalizedCrop,
  updateNormalizedCropField,
} from './crop-geometry';

describe('crop editor geometry', () => {
  test('fits a source and maps its normalized crop into Paper-space millimetres', () => {
    const source = fitCropSourcePreviewMm({ x: 10, y: 20, width: 100, height: 100 }, 200, 100);
    expect(source).toEqual({ x: 10, y: 45, width: 100, height: 50 });
    expect(normalizedCropRectMm({ x: 0.1, y: 0.2, width: 0.5, height: 0.4 }, source)).toEqual({
      x: 20,
      y: 55,
      width: 50,
      height: 20,
    });
  });

  test('resizes an unlocked corner and clamps it inside the source', () => {
    const crop = resizeNormalizedCropFromCorner({
      startCrop: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
      handle: 'north-west',
      pointerMm: { x: -10, y: 30 },
      sourcePreviewMm: { x: 0, y: 0, width: 100, height: 100 },
      aspectRatioLocked: false,
    });
    expect(crop.x).toBe(0);
    expect(crop.y).toBeCloseTo(0.3, 10);
    expect(crop.width).toBeCloseTo(0.8, 10);
    expect(crop.height).toBeCloseTo(0.5, 10);
  });

  test('moves the crop window without changing size and clamps both axes', () => {
    const crop = { x: 0.2, y: 0.3, width: 0.4, height: 0.5 };
    const moved = translateNormalizedCrop(
      crop,
      { x: 20, y: -50 },
      { x: 10, y: 20, width: 100, height: 200 },
    );
    expect(moved.x).toBeCloseTo(0.4, 10);
    expect(moved.y).toBeCloseTo(0.05, 10);
    expect(moved.width).toBe(0.4);
    expect(moved.height).toBe(0.5);
    expect(
      translateNormalizedCrop(crop, { x: 1000, y: 1000 }, { x: 0, y: 0, width: 100, height: 100 }),
    ).toEqual({ x: 0.6, y: 0.5, width: 0.4, height: 0.5 });
  });

  test('preserves the starting normalized ratio when locked', () => {
    const crop = resizeNormalizedCropFromCorner({
      startCrop: { x: 0.2, y: 0.2, width: 0.4, height: 0.2 },
      handle: 'south-east',
      pointerMm: { x: 90, y: 90 },
      sourcePreviewMm: { x: 0, y: 0, width: 100, height: 100 },
      aspectRatioLocked: true,
    });
    expect(crop.width / crop.height).toBeCloseTo(2, 10);
    expect(crop.x).toBe(0.2);
    expect(crop.y).toBe(0.2);
    expect(crop.x + crop.width).toBeLessThanOrEqual(1);
    expect(crop.y + crop.height).toBeLessThanOrEqual(1);
  });

  test('keeps numeric width and height edits on the locked ratio', () => {
    const crop = { x: 0.1, y: 0.2, width: 0.4, height: 0.2 };
    expect(updateNormalizedCropField(crop, 'width', 0.6, true)).toEqual({
      x: 0.1,
      y: 0.2,
      width: 0.6,
      height: 0.3,
    });
    const bounded = updateNormalizedCropField(crop, 'height', 1, true);
    expect(bounded.width / bounded.height).toBeCloseTo(2, 10);
    expect(bounded.x + bounded.width).toBeLessThanOrEqual(1);
  });
});
