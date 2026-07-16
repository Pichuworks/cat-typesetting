import type { PixelBounds } from '@/geometry/units';

export interface PixelCropMarkStroke {
  axis: 'horizontal' | 'vertical';
  startPx: Readonly<{ x: number; y: number }>;
  endPx: Readonly<{ x: number; y: number }>;
  strokePx: number;
}

/** Exact integer rectangle allocated by the raster worker for one butt-cap mark. */
export function cropMarkPixelBounds(mark: PixelCropMarkStroke): PixelBounds {
  const horizontal = mark.axis === 'horizontal';
  const lengthX = Math.max(1, Math.round(Math.abs(mark.endPx.x - mark.startPx.x)));
  const lengthY = Math.max(1, Math.round(Math.abs(mark.endPx.y - mark.startPx.y)));
  const width = horizontal ? lengthX : mark.strokePx;
  const height = horizontal ? mark.strokePx : lengthY;
  const left = Math.floor(
    Math.min(mark.startPx.x, mark.endPx.x) - (horizontal ? 0 : mark.strokePx / 2),
  );
  const top = Math.floor(
    Math.min(mark.startPx.y, mark.endPx.y) - (horizontal ? mark.strokePx / 2 : 0),
  );
  return { left, top, right: left + width, bottom: top + height, width, height };
}

export const pixelBoundsIntersect = (first: PixelBounds, second: PixelBounds): boolean =>
  first.left < second.right &&
  first.right > second.left &&
  first.top < second.bottom &&
  first.bottom > second.top;
