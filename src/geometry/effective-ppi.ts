import { DEFAULT_PPI_THRESHOLDS, PpiThresholdsSchema, type PpiThresholds } from '@/domain/ppi';

export interface EffectivePpiInput {
  usedWidthPx: number;
  usedHeightPx: number;
  placedWidthMm: number;
  placedHeightMm: number;
}

export interface EffectivePpi {
  x: number;
  y: number;
}

export type PpiQuality = 'high' | 'normal' | 'low' | 'warning';

export { DEFAULT_PPI_THRESHOLDS, type PpiThresholds } from '@/domain/ppi';

const requirePositive = (value: number, label: string) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${label} must be positive`);
};

/** Calculate actual source-pixel density at the physical placement size. */
export function calculateEffectivePpi(input: EffectivePpiInput): EffectivePpi {
  requirePositive(input.usedWidthPx, 'Used source width');
  requirePositive(input.usedHeightPx, 'Used source height');
  requirePositive(input.placedWidthMm, 'Placed width');
  requirePositive(input.placedHeightMm, 'Placed height');
  return {
    x: input.usedWidthPx / (input.placedWidthMm / 25.4),
    y: input.usedHeightPx / (input.placedHeightMm / 25.4),
  };
}

/** Classify by the weaker axis while retaining both numeric values. */
export function classifyEffectivePpi(
  ppi: EffectivePpi,
  thresholds: PpiThresholds = DEFAULT_PPI_THRESHOLDS,
): PpiQuality {
  PpiThresholdsSchema.parse(thresholds);
  requirePositive(ppi.x, 'Horizontal effective PPI');
  requirePositive(ppi.y, 'Vertical effective PPI');
  const minimum = Math.min(ppi.x, ppi.y);
  if (minimum >= thresholds.high) return 'high';
  if (minimum >= thresholds.normal) return 'normal';
  if (minimum >= thresholds.low) return 'low';
  return 'warning';
}
