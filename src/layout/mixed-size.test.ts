import { LayoutResultSchema } from '@/domain/layout';
import { describe, expect, test } from 'vitest';
import { layoutMixedSize } from './mixed-size';

const boundsMm = { x: 3, y: 3, width: 204, height: 291 };

const overlapArea = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

describe('mixed-size Guillotine packing', () => {
  test('places repeated groups and emits a valid common-cut plan', () => {
    const result = layoutMixedSize({
      boundsMm,
      gapMm: 0,
      optimization: 'cut-efficiency',
      groups: [
        {
          id: 'postcards',
          name: '明信片',
          trimWidthMm: 100,
          trimHeightMm: 148,
          quantity: 2,
          allowRotation: true,
        },
        {
          id: 'cards',
          name: '小卡',
          trimWidthMm: 50,
          trimHeightMm: 70,
          quantity: 4,
          allowRotation: true,
        },
      ],
    });

    expect(result.geometricFit).toBe(true);
    expect(result.placements).toHaveLength(6);
    expect(result.cutPlan?.type).toBe('cut');
    expect(result.scaleApplied).toBe(1);
    expect(LayoutResultSchema.parse(result)).toEqual(result);
  });

  test('does not claim a common-cut plan when a white gap is reserved', () => {
    const result = layoutMixedSize({
      boundsMm,
      gapMm: 3,
      optimization: 'cut-efficiency',
      groups: [
        {
          id: 'photos',
          name: '照片',
          trimWidthMm: 89,
          trimHeightMm: 127,
          quantity: 2,
          allowRotation: true,
        },
      ],
    });
    expect(result.geometricFit).toBe(true);
    expect(result.cutPlan).toBeUndefined();
    expect(result.diagnostics.some((item) => item.code === 'CUT_PLAN_REQUIRES_COMMON_CUT')).toBe(
      true,
    );
  });
});

describe('mixed-size MaxRects packing', () => {
  test('keeps every trim inside bounds without overlap', () => {
    const result = layoutMixedSize({
      boundsMm,
      gapMm: 2,
      optimization: 'sheet-utilization',
      groups: [
        {
          id: 'photos',
          name: '照片',
          trimWidthMm: 89,
          trimHeightMm: 127,
          quantity: 2,
          allowRotation: true,
        },
        {
          id: 'cards',
          name: '卡片',
          trimWidthMm: 50,
          trimHeightMm: 70,
          quantity: 3,
          allowRotation: true,
        },
      ],
    });

    expect(result.geometricFit).toBe(true);
    for (const placement of result.placements) {
      expect(placement.rectMm.x).toBeGreaterThanOrEqual(boundsMm.x);
      expect(placement.rectMm.y).toBeGreaterThanOrEqual(boundsMm.y);
      expect(placement.rectMm.x + placement.rectMm.width).toBeLessThanOrEqual(
        boundsMm.x + boundsMm.width,
      );
      expect(placement.rectMm.y + placement.rectMm.height).toBeLessThanOrEqual(
        boundsMm.y + boundsMm.height,
      );
    }
    for (let index = 0; index < result.placements.length; index += 1) {
      for (let other = index + 1; other < result.placements.length; other += 1) {
        const first = result.placements[index]!.rectMm;
        const second = result.placements[other]!.rectMm;
        expect(overlapArea(first, second)).toBe(0);
        const horizontalGap = Math.max(
          second.x - (first.x + first.width),
          first.x - (second.x + second.width),
          0,
        );
        const verticalGap = Math.max(
          second.y - (first.y + first.height),
          first.y - (second.y + second.height),
          0,
        );
        expect(horizontalGap >= 2 - 1e-9 || verticalGap >= 2 - 1e-9).toBe(true);
      }
    }
    expect(LayoutResultSchema.parse(result)).toEqual(result);
  });

  test('rotates only when permitted and reports an explicit original-size failure', () => {
    const rotated = layoutMixedSize({
      boundsMm: { x: 0, y: 0, width: 100, height: 148 },
      gapMm: 0,
      optimization: 'sheet-utilization',
      groups: [
        {
          id: 'a5',
          name: 'A5 ratio',
          trimWidthMm: 148,
          trimHeightMm: 100,
          quantity: 1,
          allowRotation: true,
        },
      ],
    });
    expect(rotated.placements[0]?.rotationDeg).toBe(90);

    const impossible = layoutMixedSize({
      boundsMm,
      gapMm: 0,
      optimization: 'sheet-utilization',
      groups: [
        {
          id: 'oversized',
          name: '超大成品',
          trimWidthMm: 300,
          trimHeightMm: 400,
          quantity: 1,
          allowRotation: true,
        },
      ],
    });
    expect(impossible.geometricFit).toBe(false);
    expect(impossible.scaleApplied).toBe(1);
    expect(impossible.diagnostics[0]?.code).toBe('MIXED_LAYOUT_UNPLACED');
  });
});
