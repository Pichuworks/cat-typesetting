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

/** Find the largest count of one fixed Trim size inside millimetre bounds. */
export interface MaximumQuantityLayoutInput {
  boundsMm: RectMm;
  trimWidthMm: number;
  trimHeightMm: number;
  gapMm: number;
  allowRotation: boolean;
}

/** Find the largest physical Trim size for a fixed count and aspect ratio. */
export interface MaximumSizeLayoutInput {
  boundsMm: RectMm;
  quantity: number;
  aspectRatio: number;
  gapMm: number;
  allowRotation: boolean;
  itemIds?: readonly string[];
}

export interface MaximumSizeLayoutResult {
  layout: LayoutResult;
  trimWidthMm: number;
  trimHeightMm: number;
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
