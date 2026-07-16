import type { LayoutResult } from '@/domain/layout';
import {
  enumerateFixedSizeCandidates,
  materializeCandidate,
  maximumCandidateScale,
} from './candidates';
import { maximumScaleDiagnostic } from './diagnostics';
import type { FixedSizeCandidate, FixedSizeLayoutInput } from './types';

const validateInput = (input: FixedSizeLayoutInput) => {
  if (!Number.isFinite(input.boundsMm.x) || !Number.isFinite(input.boundsMm.y)) {
    throw new RangeError('Layout origin must be finite');
  }
  const positive = [
    input.boundsMm.width,
    input.boundsMm.height,
    input.trimWidthMm,
    input.trimHeightMm,
  ];
  if (positive.some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new RangeError('Layout bounds and trim dimensions must be finite and positive');
  }
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new RangeError('Layout quantity must be a positive integer');
  }
  if (!Number.isFinite(input.gapMm) || input.gapMm < 0) {
    throw new RangeError('Layout gap must be finite and non-negative');
  }
  if (
    input.itemIds !== undefined &&
    (input.itemIds.length !== input.quantity ||
      new Set(input.itemIds).size !== input.itemIds.length)
  ) {
    throw new RangeError('Layout item IDs must be unique and match quantity');
  }
};

const candidateScale = (input: FixedSizeLayoutInput, candidate: FixedSizeCandidate) =>
  maximumCandidateScale(input, candidate.rows);

const compareCandidates =
  (input: FixedSizeLayoutInput) => (a: FixedSizeCandidate, b: FixedSizeCandidate) => {
    const aScale = candidateScale(input, a);
    const bScale = candidateScale(input, b);
    const aFit = aScale >= 1 - 1e-12;
    const bFit = bScale >= 1 - 1e-12;
    if (aFit !== bFit) return aFit ? -1 : 1;
    if (aScale !== bScale) return bScale - aScale;
    if (a.requiredHeightMm !== b.requiredHeightMm) return a.requiredHeightMm - b.requiredHeightMm;
    if (a.requiredWidthMm !== b.requiredWidthMm) return a.requiredWidthMm - b.requiredWidthMm;
    return a.serializedOrder.localeCompare(b.serializedOrder);
  };

/** Lay out identical trim sizes without ever applying unrequested scaling. */
export function layoutFixedSize(input: FixedSizeLayoutInput): LayoutResult {
  validateInput(input);
  const candidates = enumerateFixedSizeCandidates(input).sort(compareCandidates(input));
  const best = candidates[0];
  if (best === undefined) throw new Error('No fixed-size layout candidate was generated');
  const suggestedScale = candidateScale(input, best);
  const fitsAtFullSize = suggestedScale >= 1 - 1e-12;
  const canScaleToFit = suggestedScale > 0;
  const scaleApplied =
    fitsAtFullSize || !input.allowScaleDown || !canScaleToFit ? 1 : suggestedScale;
  const selected = scaleApplied === 1 ? best : materializeCandidate(input, best.rows, scaleApplied);
  const geometricFit = fitsAtFullSize || (input.allowScaleDown && canScaleToFit);
  const diagnostics = geometricFit
    ? scaleApplied < 1
      ? [
          {
            severity: 'warning' as const,
            code: 'SCALE_DOWN_APPLIED',
            message: `已按用户许可等比例缩小至 ${(scaleApplied * 100).toFixed(2)}%，实际成品尺寸约 ${(input.trimWidthMm * scaleApplied).toFixed(2)} × ${(input.trimHeightMm * scaleApplied).toFixed(2)} mm。`,
            data: {
              scale: scaleApplied,
              requestedWidthMm: input.trimWidthMm,
              requestedHeightMm: input.trimHeightMm,
              actualWidthMm: input.trimWidthMm * scaleApplied,
              actualHeightMm: input.trimHeightMm * scaleApplied,
            },
          },
        ]
      : []
    : [maximumScaleDiagnostic(input, suggestedScale, best.requiredWidthMm, best.requiredHeightMm)];
  const usedArea = input.trimWidthMm * input.trimHeightMm * input.quantity * scaleApplied ** 2;
  const availableArea = input.boundsMm.width * input.boundsMm.height;

  return {
    success: geometricFit,
    geometricFit,
    processingFit: geometricFit,
    utilization: Math.min(1, usedArea / availableArea),
    scaleApplied,
    requiredBoundsMm: {
      x: selected.placements.reduce(
        (minimum, placement) => Math.min(minimum, placement.rectMm.x),
        Infinity,
      ),
      y: selected.placements.reduce(
        (minimum, placement) => Math.min(minimum, placement.rectMm.y),
        Infinity,
      ),
      width: selected.requiredWidthMm,
      height: selected.requiredHeightMm,
    },
    availableBoundsMm: { ...input.boundsMm },
    diagnostics,
    placements: selected.placements,
  };
}
