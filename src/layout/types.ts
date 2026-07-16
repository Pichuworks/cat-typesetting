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

/** One repeated product group for mixed-size imposition. */
export interface MixedSizeLayoutGroupInput {
  id: string;
  name: string;
  trimWidthMm: number;
  trimHeightMm: number;
  quantity: number;
  allowRotation: boolean;
  itemIds?: readonly string[];
}

/** Input for deterministic mixed-size packing in Paper-global millimetres. */
export interface MixedSizeLayoutInput {
  boundsMm: RectMm;
  groups: readonly MixedSizeLayoutGroupInput[];
  gapMm: number;
  optimization: 'cut-efficiency' | 'sheet-utilization';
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
