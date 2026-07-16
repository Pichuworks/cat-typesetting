import { expect, test } from 'vitest';
import { readPngMetadata, writePngDensity } from './png-density';

const onePixelPng = Uint8Array.from(
  atob(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  ),
  (character) => character.charCodeAt(0),
);

test('writes and independently rereads an exact PNG pHYs density', () => {
  const written = writePngDensity(onePixelPng, 600);
  expect(readPngMetadata(written)).toEqual({
    width: 1,
    height: 1,
    bitDepth: 8,
    colorType: 4,
    pixelsPerMetreX: 23_622,
    pixelsPerMetreY: 23_622,
    densityUnit: 1,
    ppiX: 599.9988,
    ppiY: 599.9988,
  });
});

test('replaces an existing pHYs chunk instead of duplicating it', () => {
  const first = writePngDensity(onePixelPng, 300);
  const second = writePngDensity(first, 72);
  const metadata = readPngMetadata(second);
  expect(metadata.pixelsPerMetreX).toBe(2835);
  expect(metadata.ppiX).toBeCloseTo(72.009, 6);
});

test('rejects malformed or unsupported PNG data', () => {
  expect(() => readPngMetadata(new Uint8Array([1, 2, 3]))).toThrow();
  const corrupted = writePngDensity(onePixelPng, 300);
  const lastByte = corrupted.length - 1;
  corrupted[lastByte] = corrupted[lastByte]! ^ 0xff;
  expect(() => readPngMetadata(corrupted)).toThrow();
});
