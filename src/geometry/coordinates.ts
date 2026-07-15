import type { RectMm } from '@/domain/common';

export type PointMm = { x: number; y: number };

export const paperToPrintablePoint = (point: PointMm, printableBox: RectMm): PointMm => ({
  x: point.x - printableBox.x,
  y: point.y - printableBox.y,
});

export const printableToPaperPoint = (point: PointMm, printableBox: RectMm): PointMm => ({
  x: point.x + printableBox.x,
  y: point.y + printableBox.y,
});

export const paperToPrintableRect = (rect: RectMm, printableBox: RectMm): RectMm => ({
  ...paperToPrintablePoint(rect, printableBox),
  width: rect.width,
  height: rect.height,
});

export const printableToPaperRect = (rect: RectMm, printableBox: RectMm): RectMm => ({
  ...printableToPaperPoint(rect, printableBox),
  width: rect.width,
  height: rect.height,
});
