import { expect, test } from 'vitest';
import type { RectMm } from '@/domain/common';
import { alignRects, distributeRects } from './alignment';

const rectangles: RectMm[] = [
  { x: 10, y: 20, width: 20, height: 30 },
  { x: 40, y: 35, width: 10, height: 20 },
  { x: 70, y: 10, width: 30, height: 10 },
];

test('aligns rectangles in millimetres without changing their dimensions', () => {
  expect(alignRects(rectangles, 'horizontal-center')).toEqual([
    { x: 45, y: 20, width: 20, height: 30 },
    { x: 50, y: 35, width: 10, height: 20 },
    { x: 40, y: 10, width: 30, height: 10 },
  ]);
});

test('distributes inner rectangles with equal trim gaps and fixed outer bounds', () => {
  expect(distributeRects(rectangles, 'horizontal')).toEqual([
    rectangles[0],
    { x: 45, y: 35, width: 10, height: 20 },
    rectangles[2],
  ]);
});
