import type { RectMm } from '@/domain/common';
import { expect, test } from 'vitest';
import { defaultCropMarks } from '../tests/builders';
import { containsCropMarkSegment, cropMarkCrossesTrimInterior } from './feasibility';
import { cropMarkSegmentKey, generateSharedCropMarks } from './shared-grid';
import type { CropMarkItem } from './types';

const zeroBleed = { top: 0, right: 0, bottom: 0, left: 0 };

const twoByTwoGrid = (): CropMarkItem[] => [
  { id: 'a', trimBoxMm: { x: 10, y: 10, width: 100, height: 148 }, bleedInsetsMm: zeroBleed },
  { id: 'b', trimBoxMm: { x: 110, y: 10, width: 100, height: 148 }, bleedInsetsMm: zeroBleed },
  { id: 'c', trimBoxMm: { x: 10, y: 158, width: 100, height: 148 }, bleedInsetsMm: zeroBleed },
  { id: 'd', trimBoxMm: { x: 110, y: 158, width: 100, height: 148 }, bleedInsetsMm: zeroBleed },
];

test('emits coincident trim boundaries once and never draws an internal grid', () => {
  const printableBox: RectMm = { x: 0, y: 0, width: 220, height: 316 };
  const items = twoByTwoGrid();
  const result = generateSharedCropMarks(items, printableBox, defaultCropMarks());
  expect(result.processingFit).toBe(true);
  expect(new Set(result.segments.map(cropMarkSegmentKey)).size).toBe(result.segments.length);
  expect(result.segments).toHaveLength(12);
  expect(result.segments.every((segment) => containsCropMarkSegment(printableBox, segment))).toBe(
    true,
  );
  expect(
    result.segments.some((segment) =>
      items.some((item) => cropMarkCrossesTrimInterior(segment, item.trimBoxMm)),
    ),
  ).toBe(false);
  expect(
    result.segments.some(
      (segment) =>
        segment.startMm.x > 10 &&
        segment.endMm.x < 210 &&
        segment.startMm.y > 10 &&
        segment.endMm.y < 306,
    ),
  ).toBe(false);
});

test('reports processing failure without silently clipping marks', () => {
  const printableBox: RectMm = { x: 0, y: 0, width: 204, height: 291 };
  const items: CropMarkItem[] = [
    { id: 'a', trimBoxMm: { x: 0.5, y: 20, width: 100, height: 148 }, bleedInsetsMm: zeroBleed },
    { id: 'b', trimBoxMm: { x: 103.5, y: 20, width: 100, height: 148 }, bleedInsetsMm: zeroBleed },
    { id: 'c', trimBoxMm: { x: 28, y: 171, width: 148, height: 100 }, bleedInsetsMm: zeroBleed },
  ];
  const spec = defaultCropMarks();
  const result = generateSharedCropMarks(items, printableBox, spec);
  expect(result.processingFit).toBe(false);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_SPACE_INSUFFICIENT',
  );
  expect(result.segments.every((segment) => containsCropMarkSegment(printableBox, segment))).toBe(
    true,
  );
  expect(
    result.segments.every((segment) => {
      const length = Math.hypot(
        segment.endMm.x - segment.startMm.x,
        segment.endMm.y - segment.startMm.y,
      );
      return Math.abs(length - spec.lengthMm) < 1e-9;
    }),
  ).toBe(true);
});

test('keeps mark start beyond the corresponding bleed and configured offset', () => {
  const item: CropMarkItem = {
    id: 'bleed-card',
    trimBoxMm: { x: 20, y: 20, width: 100, height: 148 },
    bleedInsetsMm: { top: 3, right: 4, bottom: 5, left: 6 },
  };
  const spec = { ...defaultCropMarks(), clearanceMm: 1 };
  const result = generateSharedCropMarks([item], { x: 0, y: 0, width: 150, height: 200 }, spec);
  const top = result.segments.find((segment) => segment.side === 'top');
  const left = result.segments.find((segment) => segment.side === 'left');
  expect(
    Math.min(...[top?.startMm.y ?? 0, top?.endMm.y ?? 0].map((y) => 20 - y)),
  ).toBeGreaterThanOrEqual(7);
  expect(
    Math.min(...[left?.startMm.x ?? 0, left?.endMm.x ?? 0].map((x) => 20 - x)),
  ).toBeGreaterThanOrEqual(10);
});

test('shortens only when the collision policy explicitly allows it', () => {
  const item: CropMarkItem = {
    id: 'near-top',
    trimBoxMm: { x: 20, y: 6, width: 100, height: 148 },
    bleedInsetsMm: zeroBleed,
  };
  const result = generateSharedCropMarks(
    [item],
    { x: 0, y: 0, width: 140, height: 170 },
    { ...defaultCropMarks(), collisionPolicy: 'shorten' },
  );
  expect(result.processingFit).toBe(true);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain('CROP_MARKS_SHORTENED');
  expect(
    result.segments.some((segment) => {
      const length = Math.hypot(
        segment.endMm.x - segment.startMm.x,
        segment.endMm.y - segment.startMm.y,
      );
      return length < 5;
    }),
  ).toBe(true);
});

test.each([
  [{ strategy: 'per-item' } as const, 'CROP_MARK_STRATEGY_UNSUPPORTED'],
  [{ style: 'double' } as const, 'CROP_MARK_STYLE_UNSUPPORTED'],
  [{ colorMode: '100k' } as const, 'CROP_MARK_COLOR_UNSUPPORTED'],
])('blocks an unsupported crop-mark mode instead of silently changing it', (patch, code) => {
  const result = generateSharedCropMarks(
    twoByTwoGrid(),
    { x: 0, y: 0, width: 220, height: 316 },
    { ...defaultCropMarks(), ...patch },
  );
  expect(result.processingFit).toBe(false);
  expect(result.segments).toEqual([]);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(code);
});
