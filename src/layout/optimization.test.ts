import { LayoutResultSchema } from '@/domain/layout';
import { describe, expect, test } from 'vitest';
import { layoutMaximumQuantity, layoutMaximumSize } from './optimization';

const boundsMm = { x: 0, y: 0, width: 204, height: 291 };

describe('fixed-size maximum quantity', () => {
  test('finds the mixed-orientation three-postcard maximum', () => {
    const result = layoutMaximumQuantity({
      boundsMm,
      trimWidthMm: 100,
      trimHeightMm: 148,
      gapMm: 3,
      allowRotation: true,
    });
    expect(result.geometricFit).toBe(true);
    expect(result.placements).toHaveLength(3);
    expect(result.requiredBoundsMm).toMatchObject({ width: 203, height: 251 });
    expect(result.placements.some((placement) => placement.rotationDeg === 90)).toBe(true);
    expect(result.scaleApplied).toBe(1);
    expect(LayoutResultSchema.parse(result)).toEqual(result);
  });

  test('respects disabled rotation and returns an explicit zero result', () => {
    const unrotated = layoutMaximumQuantity({
      boundsMm,
      trimWidthMm: 100,
      trimHeightMm: 148,
      gapMm: 3,
      allowRotation: false,
    });
    expect(unrotated.placements).toHaveLength(2);
    expect(unrotated.placements.every((placement) => placement.rotationDeg === 0)).toBe(true);

    const impossible = layoutMaximumQuantity({
      boundsMm,
      trimWidthMm: 300,
      trimHeightMm: 400,
      gapMm: 0,
      allowRotation: true,
    });
    expect(impossible.geometricFit).toBe(false);
    expect(impossible.placements).toHaveLength(0);
    expect(impossible.scaleApplied).toBe(1);
    expect(LayoutResultSchema.parse(impossible)).toEqual(impossible);
  });
});

describe('fixed-quantity maximum size', () => {
  test('maximizes two A5-ratio products without reporting a scale operation', () => {
    const result = layoutMaximumSize({
      boundsMm,
      quantity: 2,
      aspectRatio: 148 / 210,
      gapMm: 0,
      allowRotation: true,
      itemIds: ['a', 'b'],
    });
    expect(result.trimHeightMm).toBeCloseTo(204, 6);
    expect(result.trimWidthMm).toBeCloseTo((148 / 210) * 204, 6);
    expect(result.layout.placements).toHaveLength(2);
    expect(result.layout.placements.map((placement) => placement.itemId)).toEqual(['a', 'b']);
    expect(result.layout.scaleApplied).toBe(1);
    expect(LayoutResultSchema.parse(result.layout)).toEqual(result.layout);
  });

  test('fails explicitly when fixed gaps alone cannot accommodate the quantity', () => {
    const result = layoutMaximumSize({
      boundsMm: { x: 0, y: 0, width: 10, height: 10 },
      quantity: 2,
      aspectRatio: 1,
      gapMm: 20,
      allowRotation: true,
    });
    expect(result.layout.geometricFit).toBe(false);
    expect(result.trimWidthMm).toBe(0);
    expect(result.layout.diagnostics[0]?.code).toBe('MAXIMUM_SIZE_UNAVAILABLE');
    expect(LayoutResultSchema.parse(result.layout)).toEqual(result.layout);
  });
});
