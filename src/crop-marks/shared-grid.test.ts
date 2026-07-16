import type { RectMm } from '@/domain/common';
import { expect, test } from 'vitest';
import { defaultCropMarks } from '../tests/builders';
import { containsCropMarkSegment, cropMarkCrossesTrimInterior } from './feasibility';
import { cropMarkSegmentKey, generateCropMarks, generateSharedCropMarks } from './shared-grid';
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

test('generates independent corner marks for each item', () => {
  const items: CropMarkItem[] = [
    { id: 'a', trimBoxMm: { x: 20, y: 20, width: 40, height: 60 }, bleedInsetsMm: zeroBleed },
    { id: 'b', trimBoxMm: { x: 90, y: 20, width: 40, height: 60 }, bleedInsetsMm: zeroBleed },
  ];
  const result = generateCropMarks(
    items,
    { x: 0, y: 0, width: 150, height: 100 },
    {
      ...defaultCropMarks(),
      strategy: 'per-item',
    },
  );
  expect(result.processingFit).toBe(true);
  expect(result.segments).toHaveLength(16);
  expect(new Set(result.segments.map(cropMarkSegmentKey)).size).toBe(16);
});

test('switches a conflicting per-item treatment to shared exterior marks', () => {
  const items: CropMarkItem[] = [
    { id: 'a', trimBoxMm: { x: 20, y: 20, width: 100, height: 50 }, bleedInsetsMm: zeroBleed },
    { id: 'b', trimBoxMm: { x: 30, y: 70, width: 100, height: 50 }, bleedInsetsMm: zeroBleed },
  ];
  const result = generateCropMarks(
    items,
    { x: 0, y: 0, width: 150, height: 140 },
    {
      ...defaultCropMarks(),
      strategy: 'per-item',
      collisionPolicy: 'switch-to-shared',
    },
  );
  expect(result.processingFit).toBe(true);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARKS_SWITCHED_TO_SHARED',
  );
  expect(result.segments).toHaveLength(14);
});

test('aligns double marks to both Trim and Bleed edges', () => {
  const item: CropMarkItem = {
    id: 'bleed-card',
    trimBoxMm: { x: 20, y: 20, width: 100, height: 60 },
    bleedInsetsMm: { top: 3, right: 3, bottom: 3, left: 3 },
  };
  const result = generateCropMarks(
    [item],
    { x: 0, y: 0, width: 140, height: 100 },
    {
      ...defaultCropMarks(),
      style: 'double',
    },
  );
  expect(result.processingFit).toBe(true);
  expect(result.segments).toHaveLength(16);
  const verticalCoordinates = new Set(
    result.segments
      .filter((segment) => segment.axis === 'vertical')
      .map((segment) => segment.boundaryMm),
  );
  expect(verticalCoordinates).toEqual(new Set([17, 20, 120, 123]));
});

test('warns when double marks coincide because an item has no bleed', () => {
  const result = generateCropMarks(
    [{ id: 'a', trimBoxMm: { x: 20, y: 20, width: 40, height: 60 }, bleedInsetsMm: zeroBleed }],
    { x: 0, y: 0, width: 80, height: 100 },
    { ...defaultCropMarks(), style: 'double' },
  );
  expect(result.processingFit).toBe(true);
  expect(result.segments).toHaveLength(8);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_DOUBLE_LINES_COINCIDE',
  );
});

test.each([
  [{ colorMode: '100k' } as const, 'CROP_MARK_COLOR_UNSUPPORTED'],
  [{ colorMode: 'registration' } as const, 'CROP_MARK_COLOR_UNSUPPORTED'],
])('blocks an unsupported crop-mark colour instead of silently changing it', (patch, code) => {
  const result = generateCropMarks(
    twoByTwoGrid(),
    { x: 0, y: 0, width: 220, height: 316 },
    { ...defaultCropMarks(), ...patch },
  );
  expect(result.processingFit).toBe(false);
  expect(result.segments).toEqual([]);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(code);
});

test('names an Imposition boundary distinctly from calibrated Printable checks', () => {
  const result = generateCropMarks(
    [{ id: 'a', trimBoxMm: { x: 4, y: 20, width: 40, height: 60 }, bleedInsetsMm: zeroBleed }],
    { x: 3, y: 3, width: 74, height: 94 },
    defaultCropMarks(),
    'imposition',
  );
  expect(result.processingFit).toBe(false);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_OUTSIDE_IMPOSITION_BOX',
  );
  expect(result.diagnostics.map((diagnostic) => diagnostic.message).join(' ')).toContain(
    'Imposition Box',
  );
  expect(result.diagnostics.map((diagnostic) => diagnostic.message).join(' ')).not.toContain(
    'Printable Box',
  );
});
