import type { RectMm } from '@/domain/common';

const MM_PER_INCH = 25.4;
const POINTS_PER_INCH = 72;

export type PixelBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

const requirePositivePpi = (ppi: number) => {
  if (!Number.isFinite(ppi) || ppi <= 0) {
    throw new RangeError('PPI must be a positive finite number');
  }
};

const requireFinite = (value: number, label: string) => {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${label} must be finite`);
  }
};

export const mmToPx = (mm: number, ppi: number): number => {
  requireFinite(mm, 'Millimetres');
  requirePositivePpi(ppi);
  return (mm / MM_PER_INCH) * ppi;
};

export const pxToMm = (px: number, ppi: number): number => {
  requireFinite(px, 'Pixels');
  requirePositivePpi(ppi);
  return (px / ppi) * MM_PER_INCH;
};

export const mmToPt = (mm: number): number => {
  requireFinite(mm, 'Millimetres');
  return (mm / MM_PER_INCH) * POINTS_PER_INCH;
};

export const ptToMm = (pt: number): number => {
  requireFinite(pt, 'Points');
  return (pt / POINTS_PER_INCH) * MM_PER_INCH;
};

export const rectMmToPixelBounds = (rect: RectMm, ppi: number): PixelBounds => {
  const left = Math.round(mmToPx(rect.x, ppi));
  const top = Math.round(mmToPx(rect.y, ppi));
  const right = Math.round(mmToPx(rect.x + rect.width, ppi));
  const bottom = Math.round(mmToPx(rect.y + rect.height, ppi));

  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
};
