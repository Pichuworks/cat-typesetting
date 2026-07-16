import { LayoutResultSchema } from '@/domain/layout';
import { describe, expect, test } from 'vitest';
import { layoutFixedSize } from './fixed-size';

const boundsMm = { x: 0, y: 0, width: 204, height: 291 };

describe('deterministic fixed-size layout', () => {
  test('does not silently shrink two A5 products', () => {
    const result = layoutFixedSize({
      boundsMm,
      trimWidthMm: 148,
      trimHeightMm: 210,
      quantity: 2,
      gapMm: 0,
      allowRotation: true,
      allowScaleDown: false,
    });
    expect(result.geometricFit).toBe(false);
    expect(result.scaleApplied).toBe(1);
    expect(result.requiredBoundsMm).toMatchObject({ width: 210, height: 296 });
    expect(
      result.diagnostics.find((diagnostic) => diagnostic.code === 'MAX_SCALE_SUGGESTION')?.data
        ?.scale,
    ).toBeCloseTo(0.9714, 4);
    expect(result.diagnostics[0]?.message).toContain('缩放后每张约 143.77 × 204.00 mm');
    expect(LayoutResultSchema.parse(result)).toEqual(result);
  });

  test('applies the suggested A5 scale only with explicit permission', () => {
    const result = layoutFixedSize({
      boundsMm,
      trimWidthMm: 148,
      trimHeightMm: 210,
      quantity: 2,
      gapMm: 0,
      allowRotation: true,
      allowScaleDown: true,
    });
    expect(result.geometricFit).toBe(true);
    expect(result.scaleApplied).toBeCloseTo(204 / 210, 8);
    expect(result.placements[0]?.rectMm.width).toBeCloseTo(204, 8);
    expect(result.placements[0]?.rectMm.height).toBeCloseTo((148 * 204) / 210, 8);
    expect(result.diagnostics[0]).toMatchObject({
      code: 'SCALE_DOWN_APPLIED',
      data: {
        requestedWidthMm: 148,
        requestedHeightMm: 210,
        actualHeightMm: 204,
      },
    });
    expect(result.diagnostics[0]?.message).toContain('实际成品尺寸约 143.77 × 204.00 mm');
  });

  test('finds the mixed three-postcard arrangement', () => {
    const result = layoutFixedSize({
      boundsMm,
      trimWidthMm: 100,
      trimHeightMm: 148,
      quantity: 3,
      gapMm: 3,
      allowRotation: true,
      allowScaleDown: false,
    });
    expect(result.geometricFit).toBe(true);
    expect(result.requiredBoundsMm.width).toBeCloseTo(203, 6);
    expect(result.requiredBoundsMm.height).toBeCloseTo(251, 6);
    expect(result.placements.filter((placement) => placement.rotationDeg === 90)).toHaveLength(1);
  });

  test('centres one 155 x 225 mm item in the printable box', () => {
    const result = layoutFixedSize({
      boundsMm,
      trimWidthMm: 155,
      trimHeightMm: 225,
      quantity: 1,
      gapMm: 0,
      allowRotation: false,
      allowScaleDown: false,
    });
    expect(result.placements[0]?.rectMm).toEqual({ x: 24.5, y: 33, width: 155, height: 225 });
  });

  test('preserves caller-provided project item identifiers', () => {
    const result = layoutFixedSize({
      boundsMm,
      trimWidthMm: 100,
      trimHeightMm: 148,
      quantity: 2,
      gapMm: 3,
      allowRotation: true,
      allowScaleDown: false,
      itemIds: ['product-alpha', 'product-beta'],
    });
    expect(result.placements.map((placement) => placement.itemId)).toEqual([
      'product-alpha',
      'product-beta',
    ]);
  });

  test('never silently scales quantities 1 through 20', () => {
    for (let quantity = 1; quantity <= 20; quantity += 1) {
      const result = layoutFixedSize({
        boundsMm,
        trimWidthMm: 89,
        trimHeightMm: 127,
        quantity,
        gapMm: 2,
        allowRotation: true,
        allowScaleDown: false,
      });
      expect(result.scaleApplied).toBe(1);
    }
  });

  test('does not report success when fixed gaps leave no space for products', () => {
    const result = layoutFixedSize({
      boundsMm: { x: 0, y: 0, width: 10, height: 10 },
      trimWidthMm: 5,
      trimHeightMm: 5,
      quantity: 2,
      gapMm: 20,
      allowRotation: true,
      allowScaleDown: true,
    });
    expect(result.geometricFit).toBe(false);
    expect(result.scaleApplied).toBe(1);
    expect(LayoutResultSchema.parse(result)).toEqual(result);
  });
});
