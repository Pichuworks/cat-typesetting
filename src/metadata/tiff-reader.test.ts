import { describe, expect, test } from 'vitest';
import { createMinimalTiff } from '../tests/fixtures/create-minimal-tiff';
import { readClassicTiffMetadata } from './tiff-reader';

describe('classic TIFF metadata reader', () => {
  test.each(['little-endian', 'big-endian'] as const)(
    'reads a %s production TIFF contract',
    (byteOrder) => {
      const iccProfile = new Uint8Array([0, 9, 8, 7, 6, 5]);
      const metadata = readClassicTiffMetadata(
        createMinimalTiff({ byteOrder, width: 48, height: 36, ppi: 600, iccProfile }),
      );

      expect(metadata).toMatchObject({
        byteOrder,
        width: 48,
        height: 36,
        bitsPerSample: [16, 16, 16],
        compression: 8,
        photometricInterpretation: 2,
        samplesPerPixel: 3,
        xResolution: 600,
        yResolution: 600,
        resolutionUnit: 2,
        ppiX: 600,
        ppiY: 600,
        predictor: 2,
        tileWidth: 16,
        tileLength: 16,
      });
      expect(metadata.iccProfile).toEqual(iccProfile);
    },
  );

  test('rejects invalid input and BigTIFF explicitly', () => {
    expect(() => readClassicTiffMetadata(new Uint8Array([1, 2, 3]))).toThrow('range is invalid');
    const bigTiffHeader = new Uint8Array([0x49, 0x49, 43, 0, 8, 0, 0, 0]);
    expect(() => readClassicTiffMetadata(bigTiffHeader)).toThrow('classic TIFF');
  });
});
