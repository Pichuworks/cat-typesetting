import type { ProductItem } from '@/domain/project';
import type { RectMm } from '@/domain/common';
import { intersectsRect } from '@/geometry/rect';
import type { Point2d } from './viewport-transform';

/** Build a normalized Paper-space rectangle from two pointer positions. */
export const marqueeRectFromPoints = (start: Point2d, end: Point2d): RectMm => ({
  x: Math.min(start.x, end.x),
  y: Math.min(start.y, end.y),
  width: Math.abs(end.x - start.x),
  height: Math.abs(end.y - start.y),
});

/** Return every product whose Trim Box overlaps the marquee rectangle. */
export const itemIdsInMarquee = (items: readonly ProductItem[], marqueeMm: RectMm): string[] => {
  if (marqueeMm.width === 0 || marqueeMm.height === 0) return [];
  return items.filter((item) => intersectsRect(item.trimBoxMm, marqueeMm)).map((item) => item.id);
};

/** Preserve the existing selection order while appending new unique matches. */
export const appendSelection = (current: readonly string[], matches: readonly string[]) => [
  ...new Set([...current, ...matches]),
];
