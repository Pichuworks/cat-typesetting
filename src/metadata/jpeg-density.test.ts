import { expect, test } from 'vitest';
import { assertJpegDensity, readJpegDensity, writeJpegDensity } from './jpeg-density';

const baseJpeg = () =>
  new Uint8Array([
    0xff, 0xd8, 0xff, 0xe2, 0, 8, 0x49, 0x43, 0x43, 0x5f, 1, 1, 0xff, 0xda, 0, 2, 0x12, 0x34, 0xff,
    0xd9,
  ]);

test('writes matching 600 PPI JFIF and EXIF fields without changing scan data', () => {
  const source = baseJpeg();
  const output = writeJpegDensity(source, 600);
  expect(readJpegDensity(output)).toEqual({
    jfif: { unit: 1, xDensity: 600, yDensity: 600 },
    exif: { resolutionUnit: 2, ppiX: 600, ppiY: 600 },
  });
  expect(() => assertJpegDensity(output, 600)).not.toThrow();
  expect(output.slice(-8)).toEqual(source.slice(-8));
});

test('replaces existing density segments instead of accumulating conflicts', () => {
  const first = writeJpegDensity(baseJpeg(), 300);
  const second = writeJpegDensity(first, 600);
  expect(readJpegDensity(second).jfif?.xDensity).toBe(600);
  expect(
    second.filter((value, index) => value === 0xe0 && second[index - 1] === 0xff),
  ).toHaveLength(1);
  expect(
    second.filter((value, index) => value === 0xe1 && second[index - 1] === 0xff),
  ).toHaveLength(1);
  expect(second.includes(0xe2)).toBe(true);
});

test('rejects invalid PPI, malformed JPEG, and metadata mismatches', () => {
  expect(() => writeJpegDensity(baseJpeg(), 0)).toThrow(RangeError);
  expect(() => writeJpegDensity(baseJpeg(), 300.5)).toThrow(RangeError);
  expect(() => writeJpegDensity(new Uint8Array([1, 2, 3]), 600)).toThrow('SOI');
  expect(() => assertJpegDensity(baseJpeg(), 600)).toThrow('验证失败');
});
