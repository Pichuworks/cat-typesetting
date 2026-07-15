import type { RectMm } from '@/domain/common';
import type { AssetRecord, ImagePlacement, ProductItem } from '@/domain/project';
import { calculateEffectivePpi, type EffectivePpi } from './effective-ppi';

export interface ResolvePlacementOptions {
  targetPpi: number;
}

export interface ResolvedImagePlacement {
  frameMm: RectMm;
  sourceRectPx: RectMm;
  destinationRectMm: RectMm;
  usedSourceWidthPx: number;
  usedSourceHeightPx: number;
  rotationDeg: ImagePlacement['rotationDeg'];
  opacity: number;
  clipToFrame: boolean;
}

export interface PanImageContentDelta {
  dxNormalized: number;
  dyNormalized: number;
}

const clamp = (value: number, minimum: number, maximum: number) =>
  Math.min(maximum, Math.max(minimum, value));

const alignmentFactor = (value: 'start' | 'center' | 'end') =>
  value === 'start' ? 0 : value === 'center' ? 0.5 : 1;

const alignDestination = (
  frame: RectMm,
  width: number,
  height: number,
  placement: ImagePlacement,
): RectMm => ({
  x:
    frame.x +
    (frame.width - width) * alignmentFactor(placement.alignment.horizontal) +
    placement.offsetX,
  y:
    frame.y +
    (frame.height - height) * alignmentFactor(placement.alignment.vertical) +
    placement.offsetY,
  width,
  height,
});

const rawCropRect = (placement: ImagePlacement, asset: AssetRecord): RectMm => ({
  x: placement.crop.x * asset.widthPx,
  y: placement.crop.y * asset.heightPx,
  width: placement.crop.width * asset.widthPx,
  height: placement.crop.height * asset.heightPx,
});

const orientedSize = (raw: RectMm, rotationDeg: ImagePlacement['rotationDeg']) =>
  rotationDeg === 90 || rotationDeg === 270
    ? { width: raw.height, height: raw.width }
    : { width: raw.width, height: raw.height };

const orientedRectToRaw = (
  oriented: RectMm,
  rawBase: RectMm,
  rotationDeg: ImagePlacement['rotationDeg'],
): RectMm => {
  if (rotationDeg === 0) {
    return {
      x: rawBase.x + oriented.x,
      y: rawBase.y + oriented.y,
      width: oriented.width,
      height: oriented.height,
    };
  }
  if (rotationDeg === 90) {
    return {
      x: rawBase.x + oriented.y,
      y: rawBase.y + rawBase.height - oriented.x - oriented.width,
      width: oriented.height,
      height: oriented.width,
    };
  }
  if (rotationDeg === 180) {
    return {
      x: rawBase.x + rawBase.width - oriented.x - oriented.width,
      y: rawBase.y + rawBase.height - oriented.y - oriented.height,
      width: oriented.width,
      height: oriented.height,
    };
  }
  return {
    x: rawBase.x + rawBase.width - oriented.y - oriented.height,
    y: rawBase.y + oriented.x,
    width: oriented.height,
    height: oriented.width,
  };
};

const requirePositive = (value: number | undefined, label: string): number => {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${label} must be available and positive`);
  }
  return value;
};

const resolveCover = (placement: ImagePlacement, rawBase: RectMm): ResolvedImagePlacement => {
  const oriented = orientedSize(rawBase, placement.rotationDeg);
  const scaleMmPerPx =
    Math.max(placement.frameMm.width / oriented.width, placement.frameMm.height / oriented.height) *
    placement.zoom;
  const visibleWidth = Math.min(oriented.width, placement.frameMm.width / scaleMmPerPx);
  const visibleHeight = Math.min(oriented.height, placement.frameMm.height / scaleMmPerPx);
  const maximumX = oriented.width - visibleWidth;
  const maximumY = oriented.height - visibleHeight;
  const orientedCrop: RectMm = {
    x: clamp(
      maximumX * alignmentFactor(placement.alignment.horizontal) - placement.offsetX / scaleMmPerPx,
      0,
      maximumX,
    ),
    y: clamp(
      maximumY * alignmentFactor(placement.alignment.vertical) - placement.offsetY / scaleMmPerPx,
      0,
      maximumY,
    ),
    width: visibleWidth,
    height: visibleHeight,
  };
  return {
    frameMm: { ...placement.frameMm },
    sourceRectPx: orientedRectToRaw(orientedCrop, rawBase, placement.rotationDeg),
    destinationRectMm: { ...placement.frameMm },
    usedSourceWidthPx: visibleWidth,
    usedSourceHeightPx: visibleHeight,
    rotationDeg: placement.rotationDeg,
    opacity: placement.opacity,
    clipToFrame: true,
  };
};

/** Resolve serializable placement controls to source pixels and Paper-global millimetres. */
export function resolveImagePlacement(
  placement: ImagePlacement,
  asset: AssetRecord,
  options: ResolvePlacementOptions,
): ResolvedImagePlacement {
  const rawBase = rawCropRect(placement, asset);
  const oriented = orientedSize(rawBase, placement.rotationDeg);
  if (placement.fitMode === 'cover') return resolveCover(placement, rawBase);

  let width = placement.frameMm.width;
  let height = placement.frameMm.height;
  if (placement.fitMode === 'contain') {
    const scale =
      Math.min(
        placement.frameMm.width / oriented.width,
        placement.frameMm.height / oriented.height,
      ) * placement.zoom;
    width = oriented.width * scale;
    height = oriented.height * scale;
  } else if (placement.fitMode === 'pixel-100') {
    const pixelSizeMm = 25.4 / requirePositive(options.targetPpi, 'Target PPI');
    width = oriented.width * pixelSizeMm * placement.zoom;
    height = oriented.height * pixelSizeMm * placement.zoom;
  } else if (placement.fitMode === 'physical-size') {
    const ppiX = requirePositive(asset.embeddedPpiX, 'Embedded horizontal PPI');
    const ppiY = requirePositive(asset.embeddedPpiY, 'Embedded vertical PPI');
    const rotated = placement.rotationDeg === 90 || placement.rotationDeg === 270;
    width = oriented.width * (25.4 / (rotated ? ppiY : ppiX)) * placement.zoom;
    height = oriented.height * (25.4 / (rotated ? ppiX : ppiY)) * placement.zoom;
  }

  return {
    frameMm: { ...placement.frameMm },
    sourceRectPx: rawBase,
    destinationRectMm:
      placement.fitMode === 'stretch'
        ? {
            x: placement.frameMm.x + placement.offsetX,
            y: placement.frameMm.y + placement.offsetY,
            width,
            height,
          }
        : alignDestination(placement.frameMm, width, height, placement),
    usedSourceWidthPx: oriented.width,
    usedSourceHeightPx: oriented.height,
    rotationDeg: placement.rotationDeg,
    opacity: placement.opacity,
    clipToFrame: true,
  };
}

/** Pan normalized image content without changing product or frame geometry. */
export function panImageContent(item: ProductItem, delta: PanImageContentDelta): ProductItem {
  if (item.placement === undefined) return item;
  const crop = item.placement.crop;
  return {
    ...item,
    placement: {
      ...item.placement,
      frameMm: { ...item.placement.frameMm },
      crop: {
        ...crop,
        x: clamp(crop.x + delta.dxNormalized, 0, 1 - crop.width),
        y: clamp(crop.y + delta.dyNormalized, 0, 1 - crop.height),
      },
    },
  };
}

/** Calculate effective PPI directly from the resolved visible source region. */
export function calculatePlacementEffectivePpi(resolved: ResolvedImagePlacement): EffectivePpi {
  return calculateEffectivePpi({
    usedWidthPx: resolved.usedSourceWidthPx,
    usedHeightPx: resolved.usedSourceHeightPx,
    placedWidthMm: resolved.destinationRectMm.width,
    placedHeightMm: resolved.destinationRectMm.height,
  });
}
