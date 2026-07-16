import type { RectMm } from '@/domain/common';
import type { LayoutDiagnostic } from '@/domain/layout';
import type { CropMarkFeasibility, CropMarkItem, CropMarkSegment, PointMm } from './types';

const EPSILON_MM = 1e-9;
export type CropMarkBoundaryKind = 'printable' | 'imposition';

const boundaryLabel = (kind: CropMarkBoundaryKind) =>
  kind === 'printable' ? 'Printable Box' : 'Imposition Box';

const pointInsideWithStroke = (point: PointMm, bounds: RectMm, halfStroke: number) =>
  point.x - halfStroke >= bounds.x - EPSILON_MM &&
  point.y - halfStroke >= bounds.y - EPSILON_MM &&
  point.x + halfStroke <= bounds.x + bounds.width + EPSILON_MM &&
  point.y + halfStroke <= bounds.y + bounds.height + EPSILON_MM;

export const containsCropMarkSegment = (bounds: RectMm, segment: CropMarkSegment) => {
  const halfStroke = segment.strokeMm / 2;
  return (
    pointInsideWithStroke(segment.startMm, bounds, halfStroke) &&
    pointInsideWithStroke(segment.endMm, bounds, halfStroke)
  );
};

export const cropMarkCrossesTrimInterior = (segment: CropMarkSegment, trim: RectMm) => {
  if (segment.axis === 'vertical') {
    if (segment.startMm.x <= trim.x || segment.startMm.x >= trim.x + trim.width) return false;
    const low = Math.min(segment.startMm.y, segment.endMm.y);
    const high = Math.max(segment.startMm.y, segment.endMm.y);
    return low < trim.y + trim.height - EPSILON_MM && high > trim.y + EPSILON_MM;
  }
  if (segment.startMm.y <= trim.y || segment.startMm.y >= trim.y + trim.height) return false;
  const low = Math.min(segment.startMm.x, segment.endMm.x);
  const high = Math.max(segment.startMm.x, segment.endMm.x);
  return low < trim.x + trim.width - EPSILON_MM && high > trim.x + EPSILON_MM;
};

/** Verify the named production boundary and Trim-interior exclusion. */
export function evaluateCropMarkFeasibility(
  segments: readonly CropMarkSegment[],
  printableBoxMm: RectMm,
  items: readonly CropMarkItem[],
  boundary: CropMarkBoundaryKind = 'printable',
): CropMarkFeasibility {
  const outside = segments.filter((segment) => !containsCropMarkSegment(printableBoxMm, segment));
  const crossing = segments.filter((segment) =>
    items.some((item) => cropMarkCrossesTrimInterior(segment, item.trimBoxMm)),
  );
  const invalidSegmentIds = [...new Set([...outside, ...crossing].map((segment) => segment.id))];
  const diagnostics: LayoutDiagnostic[] = [];
  if (outside.length > 0) {
    diagnostics.push({
      severity: 'error',
      code:
        boundary === 'printable'
          ? 'CROP_MARK_OUTSIDE_PRINTABLE_BOX'
          : 'CROP_MARK_OUTSIDE_IMPOSITION_BOX',
      message: `${outside.length} 条裁切标记超出 ${boundaryLabel(boundary)}，未进入可输出标记层。`,
      data: { segmentIds: outside.map((segment) => segment.id) },
    });
  }
  if (crossing.length > 0) {
    diagnostics.push({
      severity: 'error',
      code: 'CROP_MARK_CROSSES_TRIM',
      message: `${crossing.length} 条裁切标记穿过成品 Trim Box，未进入可输出标记层。`,
      relatedItemIds: items
        .filter((item) =>
          crossing.some((segment) => cropMarkCrossesTrimInterior(segment, item.trimBoxMm)),
        )
        .map((item) => item.id),
      data: { segmentIds: crossing.map((segment) => segment.id) },
    });
  }
  return { processingFit: invalidSegmentIds.length === 0, diagnostics, invalidSegmentIds };
}
