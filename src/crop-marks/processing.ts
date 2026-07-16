import type { InsetsMm, RectMm } from '@/domain/common';
import type { CropMarkSpec, LayoutResult } from '@/domain/layout';
import { generateCropMarks } from './shared-grid';
import type { CropMarkResult } from './types';

export interface ProcessedLayoutResult {
  layout: LayoutResult;
  cropMarks: CropMarkResult;
}

/** Apply the selected crop-mark strategy to an existing geometric layout result. */
export function applyCropMarkProcessing(
  layout: LayoutResult,
  printableBoxMm: RectMm,
  bleedInsetsMm: InsetsMm,
  spec: CropMarkSpec,
): ProcessedLayoutResult {
  if (!layout.geometricFit) {
    return {
      layout: { ...layout, success: false, processingFit: false },
      cropMarks: { processingFit: false, segments: [], diagnostics: [] },
    };
  }
  const cropMarks = generateCropMarks(
    layout.placements.map((placement) => ({
      id: placement.itemId,
      trimBoxMm: placement.rectMm,
      bleedInsetsMm,
    })),
    printableBoxMm,
    spec,
  );
  return {
    cropMarks,
    layout: {
      ...layout,
      success: cropMarks.processingFit,
      processingFit: cropMarks.processingFit,
      diagnostics: [...layout.diagnostics, ...cropMarks.diagnostics],
    },
  };
}
