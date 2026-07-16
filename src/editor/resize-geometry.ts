import type { RectMm } from '@/domain/common';
import type { Point2d } from './viewport-transform';

export type ResizeHandle = 'north-west' | 'north-east' | 'south-east' | 'south-west';

export interface ResizeRectRequest {
  startRectMm: RectMm;
  handle: ResizeHandle;
  pointerMm: Point2d;
  aspectRatioLocked: boolean;
  minimumSizeMm?: number;
}

const isWest = (handle: ResizeHandle) => handle === 'north-west' || handle === 'south-west';
const isNorth = (handle: ResizeHandle) => handle === 'north-west' || handle === 'north-east';

const requireFiniteRect = (rect: RectMm) => {
  if (
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    throw new RangeError('Resize start rectangle must be finite with positive dimensions');
  }
};

/** Resize from one corner while keeping the opposite Paper-space corner fixed. */
export function resizeRectFromCorner(request: ResizeRectRequest): RectMm {
  const { startRectMm, handle, pointerMm, aspectRatioLocked } = request;
  requireFiniteRect(startRectMm);
  if (!Number.isFinite(pointerMm.x) || !Number.isFinite(pointerMm.y)) {
    throw new RangeError('Resize pointer must use finite Paper-space coordinates');
  }
  const minimumSizeMm = request.minimumSizeMm ?? 1;
  if (!Number.isFinite(minimumSizeMm) || minimumSizeMm <= 0) {
    throw new RangeError('Minimum resize size must be finite and positive');
  }

  const anchorX = isWest(handle) ? startRectMm.x + startRectMm.width : startRectMm.x;
  const anchorY = isNorth(handle) ? startRectMm.y + startRectMm.height : startRectMm.y;
  let width = Math.max(
    minimumSizeMm,
    isWest(handle) ? anchorX - pointerMm.x : pointerMm.x - anchorX,
  );
  let height = Math.max(
    minimumSizeMm,
    isNorth(handle) ? anchorY - pointerMm.y : pointerMm.y - anchorY,
  );

  if (aspectRatioLocked) {
    const scaleX = width / startRectMm.width;
    const scaleY = height / startRectMm.height;
    const requestedScale = Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY;
    const minimumScale = Math.max(
      minimumSizeMm / startRectMm.width,
      minimumSizeMm / startRectMm.height,
    );
    const scale = Math.max(minimumScale, requestedScale);
    width = startRectMm.width * scale;
    height = startRectMm.height * scale;
  }

  return {
    x: isWest(handle) ? anchorX - width : anchorX,
    y: isNorth(handle) ? anchorY - height : anchorY,
    width,
    height,
  };
}
