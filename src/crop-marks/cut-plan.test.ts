import { CutPlanSchema } from '@/domain/layout';
import { expect, test } from 'vitest';
import { buildGridCutPlan, formatCutPlanSteps } from './cut-plan';
import type { CropMarkItem } from './types';

const bleed = { top: 0, right: 0, bottom: 0, left: 0 };

const grid = (): CropMarkItem[] => [
  { id: 'top-left', trimBoxMm: { x: 0, y: 0, width: 102, height: 148 }, bleedInsetsMm: bleed },
  { id: 'bottom-left', trimBoxMm: { x: 0, y: 148, width: 102, height: 148 }, bleedInsetsMm: bleed },
  { id: 'top-right', trimBoxMm: { x: 102, y: 0, width: 102, height: 148 }, bleedInsetsMm: bleed },
  {
    id: 'bottom-right',
    trimBoxMm: { x: 102, y: 148, width: 102, height: 148 },
    bleedInsetsMm: bleed,
  },
];

test('builds and formats a deterministic common-cut grid plan', () => {
  const result = buildGridCutPlan(grid());
  expect(result.complete).toBe(true);
  expect(result.diagnostics).toEqual([]);
  expect(CutPlanSchema.parse(result.plan)).toEqual(result.plan);
  expect(formatCutPlanSteps(result.plan)).toEqual([
    '1. 从 X = 102.0 mm 纵向切开',
    '2. 左侧区域在 Y = 148.0 mm 横向切开',
    '3. 右侧区域在 Y = 148.0 mm 横向切开',
  ]);
});

test('reports a non-guillotine or gapped arrangement as incomplete', () => {
  const items: CropMarkItem[] = [
    { id: 'left', trimBoxMm: { x: 0, y: 0, width: 100, height: 148 }, bleedInsetsMm: bleed },
    { id: 'right', trimBoxMm: { x: 103, y: 0, width: 100, height: 148 }, bleedInsetsMm: bleed },
  ];
  const result = buildGridCutPlan(items);
  expect(result.complete).toBe(false);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain('CUT_PLAN_INCOMPLETE');
});

test('formats both physical cuts needed to remove a channel', () => {
  const leaf = (id: string, x: number) => ({
    type: 'leaf' as const,
    itemIds: [id],
    boundsMm: { x, y: 0, width: 50, height: 70 },
  });
  const plan = {
    type: 'cut' as const,
    direction: 'vertical' as const,
    positionMm: 50,
    channelWidthMm: 3,
    boundsMm: { x: 0, y: 0, width: 103, height: 70 },
    first: leaf('left', 0),
    second: leaf('right', 53),
  };

  expect(CutPlanSchema.parse(plan)).toEqual(plan);
  expect(formatCutPlanSteps(plan)).toEqual([
    '1. 从 X = 50.0 mm 纵向切开',
    '2. 同一分割处再从 X = 53.0 mm 纵向切开，移除 3.0 mm 裁切通道',
  ]);
});
