import { expect, test } from 'vitest';
import { defaultCropMarks } from '../tests/builders';
import { resolveCropMarkLayoutBounds } from './reservation';

const printableBoxMm = { x: 3, y: 3, width: 204, height: 291 };
const zeroBleed = { top: 0, right: 0, bottom: 0, left: 0 };
const expectInsetsClose = (
  actual: { top: number; right: number; bottom: number; left: number },
  expected: { top: number; right: number; bottom: number; left: number },
) => {
  expect(actual.top).toBeCloseTo(expected.top, 10);
  expect(actual.right).toBeCloseTo(expected.right, 10);
  expect(actual.bottom).toBeCloseTo(expected.bottom, 10);
  expect(actual.left).toBeCloseTo(expected.left, 10);
};

test('automatically reserves one shared exterior crop-mark footprint', () => {
  const result = resolveCropMarkLayoutBounds(
    printableBoxMm,
    printableBoxMm,
    zeroBleed,
    defaultCropMarks(),
  );
  expect(result.boundsMm.x).toBeCloseTo(11.05, 10);
  expect(result.boundsMm.y).toBeCloseTo(11.05, 10);
  expect(result.boundsMm.width).toBeCloseTo(187.9, 10);
  expect(result.boundsMm.height).toBeCloseTo(274.9, 10);
  expectInsetsClose(result.requiredInsetsMm, {
    top: 8.05,
    right: 8.05,
    bottom: 8.05,
    left: 8.05,
  });
  expectInsetsClose(result.additionalInsetsMm, {
    top: 8.05,
    right: 8.05,
    bottom: 8.05,
    left: 8.05,
  });
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_SPACE_RESERVED',
  );
});

test('does not reserve the same space twice when Imposition already provides it', () => {
  const impositionBoxMm = { x: 13, y: 13, width: 184, height: 271 };
  const result = resolveCropMarkLayoutBounds(
    printableBoxMm,
    impositionBoxMm,
    zeroBleed,
    defaultCropMarks(),
  );
  expect(result.boundsMm).toEqual(impositionBoxMm);
  expect(result.additionalInsetsMm).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
  expect(result.diagnostics).toEqual([]);
});

test.each(['manual', 'none'] as const)(
  'leaves the user Imposition Box unchanged for %s reservation',
  (reserveSpace) => {
    const impositionBoxMm = { x: 6, y: 7, width: 196, height: 281 };
    const result = resolveCropMarkLayoutBounds(printableBoxMm, impositionBoxMm, zeroBleed, {
      ...defaultCropMarks(),
      reserveSpace,
    });
    expect(result.boundsMm).toEqual(impositionBoxMm);
    expect(result.requiredInsetsMm).toEqual(zeroBleed);
    expect(result.diagnostics).toEqual([]);
  },
);

test('adds each corresponding bleed side to the automatic reserve', () => {
  const result = resolveCropMarkLayoutBounds(
    printableBoxMm,
    printableBoxMm,
    { top: 3, right: 4, bottom: 5, left: 6 },
    defaultCropMarks(),
  );
  expectInsetsClose(result.requiredInsetsMm, {
    top: 11.05,
    right: 12.05,
    bottom: 13.05,
    left: 14.05,
  });
  expect(result.boundsMm.x).toBeCloseTo(17.05, 10);
  expect(result.boundsMm.y).toBeCloseTo(14.05, 10);
  expect(result.boundsMm.width).toBeCloseTo(177.9, 10);
  expect(result.boundsMm.height).toBeCloseTo(266.9, 10);
});

test('returns a zero solve box and a diagnostic when marks consume the sheet', () => {
  const result = resolveCropMarkLayoutBounds(printableBoxMm, printableBoxMm, zeroBleed, {
    ...defaultCropMarks(),
    lengthMm: 200,
  });
  expect(result.boundsMm.width).toBe(0);
  expect(result.boundsMm.height).toBe(0);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_RESERVATION_EXCEEDS_PRINTABLE_BOX',
  );
});
