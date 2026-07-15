import type { RectMm } from '@/domain/common';
import type { LayoutDiagnostic, LayoutPlacement, LayoutResult } from '@/domain/layout';

/** Input for deterministic fixed-size imposition. All dimensions are millimetres. */
export interface FixedSizeLayoutInput {
  boundsMm: RectMm;
  trimWidthMm: number;
  trimHeightMm: number;
  quantity: number;
  gapMm: number;
  allowRotation: boolean;
  allowScaleDown: boolean;
  itemIds?: readonly string[];
}

export interface LayoutRowSpec {
  count: number;
  rotatedCount: number;
}

export interface FixedSizeCandidate {
  rows: readonly LayoutRowSpec[];
  scale: number;
  requiredWidthMm: number;
  requiredHeightMm: number;
  placements: LayoutPlacement[];
  serializedOrder: string;
}

export type FixedSizeLayoutResult = LayoutResult;
export type FixedSizeDiagnostic = LayoutDiagnostic;
