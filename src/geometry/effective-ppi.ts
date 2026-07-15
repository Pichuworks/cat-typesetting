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

export interface PpiThresholds {
  high: number;
  normal: number;
  low: number;
}

export type PpiQuality = 'high' | 'normal' | 'low' | 'warning';

export const DEFAULT_PPI_THRESHOLDS: PpiThresholds = {
  high: 600,
  normal: 300,
  low: 200,
};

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

const validateThresholds = (thresholds: PpiThresholds) => {
  requirePositive(thresholds.high, 'High PPI threshold');
  requirePositive(thresholds.normal, 'Normal PPI threshold');
  requirePositive(thresholds.low, 'Low PPI threshold');
  if (!(thresholds.high > thresholds.normal && thresholds.normal > thresholds.low)) {
    throw new RangeError('PPI thresholds must be ordered high > normal > low');
  }
};

/** Classify by the weaker axis while retaining both numeric values. */
export function classifyEffectivePpi(
  ppi: EffectivePpi,
  thresholds: PpiThresholds = DEFAULT_PPI_THRESHOLDS,
): PpiQuality {
  validateThresholds(thresholds);
  requirePositive(ppi.x, 'Horizontal effective PPI');
  requirePositive(ppi.y, 'Vertical effective PPI');
  const minimum = Math.min(ppi.x, ppi.y);
  if (minimum >= thresholds.high) return 'high';
  if (minimum >= thresholds.normal) return 'normal';
  if (minimum >= thresholds.low) return 'low';
  return 'warning';
}
