import { describe, expect, test } from 'vitest';
import {
  calculateEffectivePpi,
  classifyEffectivePpi,
  DEFAULT_PPI_THRESHOLDS,
} from './effective-ppi';

test('calculates effective PPI from used pixels and placed millimetres', () => {
  const result = calculateEffectivePpi({
    usedWidthPx: 1622,
    usedHeightPx: 2378,
    placedWidthMm: 100,
    placedHeightMm: 148,
  });
  expect(result.x).toBeCloseTo(411.988, 3);
  expect(result.y).toBeCloseTo(408.116, 3);
});

describe('effective PPI quality', () => {
  test.each([
    [600, 'high'],
    [300, 'normal'],
    [200, 'low'],
    [199.99, 'warning'],
  ] as const)('classifies %s PPI as %s', (value, expected) => {
    expect(classifyEffectivePpi({ x: value + 20, y: value })).toBe(expected);
  });

  test('uses configurable thresholds and the weaker axis', () => {
    expect(classifyEffectivePpi({ x: 720, y: 450 }, { high: 500, normal: 400, low: 250 })).toBe(
      'normal',
    );
    expect(DEFAULT_PPI_THRESHOLDS).toEqual({ high: 600, normal: 300, low: 200 });
  });
});
