import { LayoutResultSchema } from '@/domain/layout';
import { expect, test } from 'vitest';
import { layoutFixedSize } from '../layout/fixed-size';
import { defaultCropMarks } from '../tests/builders';
import { applySharedCropMarkProcessing } from './processing';

test('separates postcard geometric fit from crop-mark processing fit', () => {
  const printableBoxMm = { x: 0, y: 0, width: 204, height: 291 };
  const geometric = layoutFixedSize({
    boundsMm: printableBoxMm,
    trimWidthMm: 100,
    trimHeightMm: 148,
    quantity: 3,
    gapMm: 3,
    allowRotation: true,
    allowScaleDown: false,
  });
  const result = applySharedCropMarkProcessing(
    geometric,
    printableBoxMm,
    { top: 0, right: 0, bottom: 0, left: 0 },
    defaultCropMarks(),
  );
  expect(result.layout.geometricFit).toBe(true);
  expect(result.layout.processingFit).toBe(false);
  expect(result.layout.success).toBe(false);
  expect(result.layout.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_SPACE_INSUFFICIENT',
  );
  expect(LayoutResultSchema.parse(result.layout)).toEqual(result.layout);
});
