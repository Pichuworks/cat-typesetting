import type { Point2d } from './viewport-transform';
import type { RectMm } from '@/domain/common';
import type { ProjectDocument } from '@/domain/project';
import { getImpositionBoxMm, getPaperBoxMm, getPrintableBoxMm } from '@/geometry/boxes';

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

export interface SnapCandidateSet {
  xCandidatesMm: number[];
  yCandidatesMm: number[];
}

export interface SnapGuide {
  axis: 'x' | 'y';
  positionMm: number;
}

export interface RectTranslationSnapRequest extends SnapCandidateSet {
  rectsMm: readonly RectMm[];
  translationMm: Point2d;
  toleranceCssPx: number;
  cssPxPerMm: number;
}

export interface RectTranslationSnapResult {
  translationMm: Point2d;
  guides: SnapGuide[];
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

const rectAxes = (rect: RectMm) => ({
  x: [rect.x, rect.x + rect.width / 2, rect.x + rect.width],
  y: [rect.y, rect.y + rect.height / 2, rect.y + rect.height],
});

const uniqueSorted = (values: readonly number[]) =>
  [...new Set(values.filter(Number.isFinite))].sort((a, b) => a - b);

/** Collect edge and centre snap lines from page boxes and all non-moving products. */
export const createProjectSnapCandidates = (
  project: ProjectDocument,
  movingItemIds: readonly string[],
): SnapCandidateSet => {
  const excluded = new Set(movingItemIds);
  const rects = [
    getPaperBoxMm(project.printProfile),
    getPrintableBoxMm(project.printProfile),
    getImpositionBoxMm(project),
    ...project.items.filter((item) => !excluded.has(item.id)).map((item) => item.trimBoxMm),
  ];
  return {
    xCandidatesMm: uniqueSorted([
      ...rects.flatMap((rect) => rectAxes(rect).x),
      ...project.guidesMm
        .filter((guide) => guide.axis === 'vertical')
        .map((guide) => guide.positionMm),
    ]),
    yCandidatesMm: uniqueSorted([
      ...rects.flatMap((rect) => rectAxes(rect).y),
      ...project.guidesMm
        .filter((guide) => guide.axis === 'horizontal')
        .map((guide) => guide.positionMm),
    ]),
  };
};

const selectionBounds = (rects: readonly RectMm[]): RectMm => {
  if (rects.length === 0) throw new RangeError('Snapping requires at least one rectangle');
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
};

interface AxisSnap {
  translation: number;
  guide?: number;
}

const snapAxis = (
  anchors: readonly number[],
  candidates: readonly number[],
  translation: number,
  toleranceMm: number,
): AxisSnap => {
  const match = anchors
    .flatMap((anchor, anchorIndex) =>
      candidates.map((candidate) => ({
        candidate,
        anchorIndex,
        correction: candidate - (anchor + translation),
      })),
    )
    .filter(
      ({ candidate, correction }) =>
        Number.isFinite(candidate) && Math.abs(correction) <= toleranceMm,
    )
    .sort(
      (first, second) =>
        Math.abs(first.correction) - Math.abs(second.correction) ||
        first.candidate - second.candidate ||
        first.anchorIndex - second.anchorIndex,
    )[0];
  return match === undefined
    ? { translation }
    : { translation: translation + match.correction, guide: match.candidate };
};

/** Snap a moving selection as one rigid Paper-space group. */
export const snapRectTranslation = (
  request: RectTranslationSnapRequest,
): RectTranslationSnapResult => {
  if (
    !Number.isFinite(request.cssPxPerMm) ||
    request.cssPxPerMm <= 0 ||
    !Number.isFinite(request.toleranceCssPx) ||
    request.toleranceCssPx < 0 ||
    !Number.isFinite(request.translationMm.x) ||
    !Number.isFinite(request.translationMm.y)
  ) {
    throw new RangeError('Snap translation, scale and tolerance must be finite and valid');
  }
  const bounds = selectionBounds(request.rectsMm);
  const axes = rectAxes(bounds);
  const toleranceMm = request.toleranceCssPx / request.cssPxPerMm;
  const x = snapAxis(axes.x, request.xCandidatesMm, request.translationMm.x, toleranceMm);
  const y = snapAxis(axes.y, request.yCandidatesMm, request.translationMm.y, toleranceMm);
  return {
    translationMm: { x: x.translation, y: y.translation },
    guides: [
      ...(x.guide === undefined ? [] : [{ axis: 'x' as const, positionMm: x.guide }]),
      ...(y.guide === undefined ? [] : [{ axis: 'y' as const, positionMm: y.guide }]),
    ],
  };
};
