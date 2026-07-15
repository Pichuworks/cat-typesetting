import { describe, expect, test } from 'vitest';
import { minimumTrimGapMm } from './spacing';

const base = { userGapMm: 3, bleedAEdgeMm: 2, bleedBEdgeMm: 4, cuttingChannelMm: 1 };

describe('trim spacing policy', () => {
  test.each([
    ['common-cut', 0],
    ['white-gap', 3],
    ['independent-bleed', 6],
    ['independent-channel', 7],
  ] as const)('resolves %s spacing', (strategy, expected) => {
    expect(minimumTrimGapMm({ ...base, strategy })).toBe(expected);
  });

  test('rejects negative dimensions', () => {
    expect(() => minimumTrimGapMm({ ...base, strategy: 'white-gap', userGapMm: -1 })).toThrow(
      RangeError,
    );
  });
});
