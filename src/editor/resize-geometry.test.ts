import { expect, test } from 'vitest';
import { resizeRectFromCorner } from './resize-geometry';

test('resizes an unlocked rectangle from each dragged axis around the opposite corner', () => {
  expect(
    resizeRectFromCorner({
      startRectMm: { x: 10, y: 20, width: 100, height: 50 },
      handle: 'south-east',
      pointerMm: { x: 130, y: 90 },
      aspectRatioLocked: false,
    }),
  ).toEqual({ x: 10, y: 20, width: 120, height: 70 });

  expect(
    resizeRectFromCorner({
      startRectMm: { x: 10, y: 20, width: 100, height: 50 },
      handle: 'north-west',
      pointerMm: { x: 5, y: 10 },
      aspectRatioLocked: false,
    }),
  ).toEqual({ x: 5, y: 10, width: 105, height: 60 });
});

test('preserves the original ratio using the dominant pointer scale', () => {
  expect(
    resizeRectFromCorner({
      startRectMm: { x: 10, y: 20, width: 100, height: 50 },
      handle: 'south-east',
      pointerMm: { x: 130, y: 60 },
      aspectRatioLocked: true,
    }),
  ).toEqual({ x: 10, y: 20, width: 120, height: 60 });
});

test('clamps at the minimum size instead of flipping past the fixed corner', () => {
  expect(
    resizeRectFromCorner({
      startRectMm: { x: 10, y: 20, width: 100, height: 50 },
      handle: 'north-west',
      pointerMm: { x: 200, y: 100 },
      aspectRatioLocked: false,
      minimumSizeMm: 2,
    }),
  ).toEqual({ x: 108, y: 68, width: 2, height: 2 });
});

test('rejects invalid resize geometry rather than emitting non-finite project data', () => {
  expect(() =>
    resizeRectFromCorner({
      startRectMm: { x: 0, y: 0, width: 100, height: 50 },
      handle: 'south-east',
      pointerMm: { x: Number.NaN, y: 20 },
      aspectRatioLocked: false,
    }),
  ).toThrow('finite Paper-space coordinates');
});
