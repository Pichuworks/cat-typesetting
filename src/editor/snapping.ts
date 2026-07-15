import type { Point2d } from './viewport-transform';

export interface PointSnapRequest {
  pointMm: Point2d;
  xCandidatesMm: readonly number[];
  yCandidatesMm: readonly number[];
  toleranceCssPx: number;
  cssPxPerMm: number;
}

export interface PointSnapResult {
  pointMm: Point2d;
  snappedX?: number;
  snappedY?: number;
}

const nearestWithin = (value: number, candidates: readonly number[], toleranceMm: number) =>
  candidates
    .filter(Number.isFinite)
    .map((candidate) => ({ candidate, distance: Math.abs(candidate - value) }))
    .filter(({ distance }) => distance <= toleranceMm)
    .sort((a, b) => a.distance - b.distance || a.candidate - b.candidate)[0]?.candidate;

/** Snap a paper-space point using a tolerance that remains constant on screen. */
export function snapPointToCandidates(request: PointSnapRequest): PointSnapResult {
  if (
    !Number.isFinite(request.cssPxPerMm) ||
    request.cssPxPerMm <= 0 ||
    !Number.isFinite(request.toleranceCssPx) ||
    request.toleranceCssPx < 0
  ) {
    throw new RangeError('Snap scale must be positive and tolerance must be non-negative');
  }
  const toleranceMm = request.toleranceCssPx / request.cssPxPerMm;
  const snappedX = nearestWithin(request.pointMm.x, request.xCandidatesMm, toleranceMm);
  const snappedY = nearestWithin(request.pointMm.y, request.yCandidatesMm, toleranceMm);
  return {
    pointMm: {
      x: snappedX ?? request.pointMm.x,
      y: snappedY ?? request.pointMm.y,
    },
    ...(snappedX !== undefined && { snappedX }),
    ...(snappedY !== undefined && { snappedY }),
  };
}
