import { describe, expect, test } from 'vitest';
import { centerRect, insetRect, outsetRect, rotateInsetsClockwise, uniformInsets } from './rect';

describe('rectangle geometry', () => {
  test('centres 155 x 225 mm in printable-local coordinates', () => {
    expect(centerRect({ x: 0, y: 0, width: 204, height: 291 }, 155, 225)).toEqual({
      x: 24.5,
      y: 33,
      width: 155,
      height: 225,
    });
  });

  test('insets and outsets each physical side', () => {
    const rect = { x: 10, y: 20, width: 100, height: 80 };
    const insets = { top: 1, right: 2, bottom: 3, left: 4 };

    expect(insetRect(rect, insets)).toEqual({ x: 14, y: 21, width: 94, height: 76 });
    expect(outsetRect(rect, insets)).toEqual({ x: 6, y: 19, width: 106, height: 84 });
    expect(uniformInsets(3)).toEqual({ top: 3, right: 3, bottom: 3, left: 3 });
  });

  test('rejects an inset operation that would create a negative box', () => {
    expect(() =>
      insetRect({ x: 0, y: 0, width: 10, height: 10 }, { top: 6, right: 6, bottom: 6, left: 6 }),
    ).toThrow(RangeError);
  });

  test('rotates asymmetric physical sides clockwise and returns after four turns', () => {
    const original = { top: 1, right: 2, bottom: 3, left: 4 };
    const once = rotateInsetsClockwise(original);
    expect(once).toEqual({ top: 4, right: 1, bottom: 2, left: 3 });
    expect(
      rotateInsetsClockwise(
        rotateInsetsClockwise(rotateInsetsClockwise(rotateInsetsClockwise(original))),
      ),
    ).toEqual(original);
  });
});
