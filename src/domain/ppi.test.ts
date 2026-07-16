import { expect, test } from 'vitest';
import { DEFAULT_PPI_THRESHOLDS, PpiThresholdsSchema } from './ppi';

test('validates strictly ordered positive integer PPI thresholds', () => {
  expect(PpiThresholdsSchema.parse(DEFAULT_PPI_THRESHOLDS)).toEqual({
    high: 600,
    normal: 300,
    low: 200,
  });
  expect(PpiThresholdsSchema.safeParse({ high: 300, normal: 300, low: 200 }).success).toBe(false);
  expect(PpiThresholdsSchema.safeParse({ high: 600, normal: 300, low: 0 }).success).toBe(false);
  expect(PpiThresholdsSchema.safeParse({ high: 600.5, normal: 300, low: 200 }).success).toBe(false);
});
