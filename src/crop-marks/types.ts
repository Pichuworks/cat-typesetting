import type { InsetsMm, RectMm } from '@/domain/common';
import type { CropMarkSpec, CutPlan, LayoutDiagnostic } from '@/domain/layout';

export interface PointMm {
  x: number;
  y: number;
}

/** One physical crop-mark stroke in Paper-global millimetres. */
export interface CropMarkSegment {
  id: string;
  axis: 'horizontal' | 'vertical';
  boundaryMm: number;
  side: 'top' | 'right' | 'bottom' | 'left';
  startMm: PointMm;
  endMm: PointMm;
  strokeMm: number;
  colorMode: CropMarkSpec['colorMode'];
}

export interface CropMarkItem {
  id: string;
  trimBoxMm: RectMm;
  bleedInsetsMm: InsetsMm;
}

export interface CropMarkResult {
  processingFit: boolean;
  segments: CropMarkSegment[];
  diagnostics: LayoutDiagnostic[];
}

export interface CropMarkFeasibility {
  processingFit: boolean;
  diagnostics: LayoutDiagnostic[];
  invalidSegmentIds: string[];
}

export interface CutPlanResult {
  complete: boolean;
  plan: CutPlan;
  diagnostics: LayoutDiagnostic[];
}
