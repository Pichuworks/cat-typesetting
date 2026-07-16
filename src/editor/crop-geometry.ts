import type { RectMm } from '@/domain/common';
import type { NormalizedCrop } from '@/domain/project';
import type { ResizeHandle } from './resize-geometry';

export type CropResizeHandle = ResizeHandle;

const MINIMUM_CROP = 0.001;
const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

/** Fit the complete source image inside a Paper-space editor frame. */
export function fitCropSourcePreviewMm(
  frameMm: RectMm,
  sourceWidthPx: number,
  sourceHeightPx: number,
): RectMm {
  if (
    !Number.isFinite(sourceWidthPx) ||
    !Number.isFinite(sourceHeightPx) ||
    sourceWidthPx <= 0 ||
    sourceHeightPx <= 0
  ) {
    throw new RangeError('Crop source dimensions must be positive');
  }
  const scale = Math.min(frameMm.width / sourceWidthPx, frameMm.height / sourceHeightPx);
  const width = sourceWidthPx * scale;
  const height = sourceHeightPx * scale;
  return {
    x: frameMm.x + (frameMm.width - width) / 2,
    y: frameMm.y + (frameMm.height - height) / 2,
    width,
    height,
  };
}

/** Map the normalized source crop to its editor preview rectangle. */
export const normalizedCropRectMm = (crop: NormalizedCrop, sourcePreviewMm: RectMm): RectMm => ({
  x: sourcePreviewMm.x + crop.x * sourcePreviewMm.width,
  y: sourcePreviewMm.y + crop.y * sourcePreviewMm.height,
  width: crop.width * sourcePreviewMm.width,
  height: crop.height * sourcePreviewMm.height,
});

/** Translate a normalized crop by a Paper-space drag without changing its size. */
export function translateNormalizedCrop(
  startCrop: NormalizedCrop,
  totalDeltaMm: { x: number; y: number },
  sourcePreviewMm: RectMm,
): NormalizedCrop {
  if (!Number.isFinite(totalDeltaMm.x) || !Number.isFinite(totalDeltaMm.y)) {
    throw new RangeError('Crop translation must be finite');
  }
  return {
    ...startCrop,
    x: clamp(startCrop.x + totalDeltaMm.x / sourcePreviewMm.width, 0, 1 - startCrop.width),
    y: clamp(startCrop.y + totalDeltaMm.y / sourcePreviewMm.height, 0, 1 - startCrop.height),
  };
}

const normalizedPoint = (pointMm: { x: number; y: number }, sourcePreviewMm: RectMm) => ({
  x: clamp((pointMm.x - sourcePreviewMm.x) / sourcePreviewMm.width, 0, 1),
  y: clamp((pointMm.y - sourcePreviewMm.y) / sourcePreviewMm.height, 0, 1),
});

/** Resize one normalized crop corner while keeping the opposite corner fixed. */
export function resizeNormalizedCropFromCorner(input: {
  startCrop: NormalizedCrop;
  handle: CropResizeHandle;
  pointerMm: { x: number; y: number };
  sourcePreviewMm: RectMm;
  aspectRatioLocked: boolean;
}): NormalizedCrop {
  const pointer = normalizedPoint(input.pointerMm, input.sourcePreviewMm);
  const left = input.startCrop.x;
  const top = input.startCrop.y;
  const right = left + input.startCrop.width;
  const bottom = top + input.startCrop.height;
  const west = input.handle.endsWith('west');
  const north = input.handle.startsWith('north');
  const fixedX = west ? right : left;
  const fixedY = north ? bottom : top;
  let width = Math.max(MINIMUM_CROP, west ? fixedX - pointer.x : pointer.x - fixedX);
  let height = Math.max(MINIMUM_CROP, north ? fixedY - pointer.y : pointer.y - fixedY);

  if (input.aspectRatioLocked) {
    const scaleX = width / input.startCrop.width;
    const scaleY = height / input.startCrop.height;
    let scale = Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY;
    const maximumWidth = west ? fixedX : 1 - fixedX;
    const maximumHeight = north ? fixedY : 1 - fixedY;
    scale = clamp(
      scale,
      Math.max(MINIMUM_CROP / input.startCrop.width, MINIMUM_CROP / input.startCrop.height),
      Math.min(maximumWidth / input.startCrop.width, maximumHeight / input.startCrop.height),
    );
    width = input.startCrop.width * scale;
    height = input.startCrop.height * scale;
  }

  width = Math.min(width, west ? fixedX : 1 - fixedX);
  height = Math.min(height, north ? fixedY : 1 - fixedY);
  return {
    x: west ? fixedX - width : fixedX,
    y: north ? fixedY - height : fixedY,
    width,
    height,
  };
}

/** Update one exact crop field, optionally preserving the current normalized ratio. */
export function updateNormalizedCropField(
  crop: NormalizedCrop,
  field: keyof NormalizedCrop,
  value: number,
  aspectRatioLocked: boolean,
): NormalizedCrop {
  if (!Number.isFinite(value)) return crop;
  if (field === 'x') return { ...crop, x: clamp(value, 0, 1 - crop.width) };
  if (field === 'y') return { ...crop, y: clamp(value, 0, 1 - crop.height) };
  if (!aspectRatioLocked) {
    return field === 'width'
      ? { ...crop, width: clamp(value, MINIMUM_CROP, 1 - crop.x) }
      : { ...crop, height: clamp(value, MINIMUM_CROP, 1 - crop.y) };
  }

  const ratio = crop.width / crop.height;
  if (field === 'width') {
    const width = Math.min(clamp(value, MINIMUM_CROP, 1 - crop.x), (1 - crop.y) * ratio);
    return { ...crop, width, height: width / ratio };
  }
  const height = Math.min(clamp(value, MINIMUM_CROP, 1 - crop.y), (1 - crop.x) / ratio);
  return { ...crop, width: height * ratio, height };
}
