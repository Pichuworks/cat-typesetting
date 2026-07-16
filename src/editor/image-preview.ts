import type { RectMm } from '@/domain/common';
import type { ImagePlacement } from '@/domain/project';

export interface SvgMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

/** Map full-source preview pixels to the same crop/rotation/destination used by RenderPlan. */
export function sourceToDestinationMatrix(
  sourceRectPx: RectMm,
  destinationMm: RectMm,
  rotationDeg: ImagePlacement['rotationDeg'],
): SvgMatrix {
  if (rotationDeg === 0) {
    const scaleX = destinationMm.width / sourceRectPx.width;
    const scaleY = destinationMm.height / sourceRectPx.height;
    return {
      a: scaleX,
      b: 0,
      c: 0,
      d: scaleY,
      e: destinationMm.x - sourceRectPx.x * scaleX,
      f: destinationMm.y - sourceRectPx.y * scaleY,
    };
  }
  if (rotationDeg === 90) {
    const scaleX = destinationMm.width / sourceRectPx.height;
    const scaleY = destinationMm.height / sourceRectPx.width;
    return {
      a: 0,
      b: scaleY,
      c: -scaleX,
      d: 0,
      e: destinationMm.x + (sourceRectPx.y + sourceRectPx.height) * scaleX,
      f: destinationMm.y - sourceRectPx.x * scaleY,
    };
  }
  if (rotationDeg === 180) {
    const scaleX = destinationMm.width / sourceRectPx.width;
    const scaleY = destinationMm.height / sourceRectPx.height;
    return {
      a: -scaleX,
      b: 0,
      c: 0,
      d: -scaleY,
      e: destinationMm.x + (sourceRectPx.x + sourceRectPx.width) * scaleX,
      f: destinationMm.y + (sourceRectPx.y + sourceRectPx.height) * scaleY,
    };
  }
  const scaleX = destinationMm.width / sourceRectPx.height;
  const scaleY = destinationMm.height / sourceRectPx.width;
  return {
    a: 0,
    b: -scaleY,
    c: scaleX,
    d: 0,
    e: destinationMm.x - sourceRectPx.y * scaleX,
    f: destinationMm.y + (sourceRectPx.x + sourceRectPx.width) * scaleY,
  };
}

export const svgMatrixValue = (matrix: SvgMatrix) =>
  `matrix(${matrix.a} ${matrix.b} ${matrix.c} ${matrix.d} ${matrix.e} ${matrix.f})`;
