import type { AssetRecord, ImagePlacement, ProductItem } from '@/domain/project';
import { expect, test } from 'vitest';
import {
  calculatePlacementEffectivePpi,
  panImageContent,
  resolveImagePlacement,
  resolveProductImagePlacement,
} from './image-placement';

const asset: AssetRecord = {
  id: 'asset',
  name: 'photo.tif',
  mimeType: 'image/tiff',
  widthPx: 3000,
  heightPx: 2000,
  embeddedPpiX: 300,
  embeddedPpiY: 300,
  blobKey: 'assets/photo',
  relinkState: 'linked',
};

const placement = (fitMode: ImagePlacement['fitMode']): ImagePlacement => ({
  assetId: asset.id,
  frameMm: { x: 10, y: 20, width: 100, height: 100 },
  crop: { x: 0, y: 0, width: 1, height: 1 },
  fitMode,
  bleedMode: 'fill',
  alignment: { horizontal: 'center', vertical: 'center' },
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
  opacity: 1,
});

test('editing image content leaves trim and frame geometry unchanged', () => {
  const initialPlacement = {
    ...placement('cover'),
    crop: { x: 0.1, y: 0.1, width: 0.8, height: 0.8 },
  };
  const item: ProductItem = {
    id: 'item',
    name: 'Photo',
    trimBoxMm: { x: 10, y: 20, width: 100, height: 100 },
    bleedInsetsMm: { top: 3, right: 3, bottom: 3, left: 3 },
    safeInsetsMm: { top: 5, right: 5, bottom: 5, left: 5 },
    placement: initialPlacement,
    locked: false,
    aspectRatioLocked: true,
  };
  const next = panImageContent(item, { dxNormalized: 0.1, dyNormalized: -0.05 });
  expect(next.trimBoxMm).toEqual(item.trimBoxMm);
  expect(next.placement?.frameMm).toEqual(item.placement?.frameMm);
  expect(next.placement?.crop).not.toEqual(item.placement?.crop);
  expect(item.placement?.crop).toEqual(initialPlacement.crop);
});

test('fills the Bleed Box without moving Trim authority', () => {
  const item: ProductItem = {
    id: 'item',
    name: 'Photo',
    trimBoxMm: { x: 10, y: 20, width: 100, height: 100 },
    bleedInsetsMm: { top: 3, right: 4, bottom: 5, left: 6 },
    safeInsetsMm: { top: 5, right: 5, bottom: 5, left: 5 },
    placement: placement('cover'),
    locked: false,
    aspectRatioLocked: true,
  };
  const filled = resolveProductImagePlacement(item, asset, { targetPpi: 600 });
  expect(filled.frameMm).toEqual({ x: 4, y: 17, width: 110, height: 108 });
  expect(filled.clipRectMm).toEqual(filled.frameMm);
  expect(filled.destinationRectMm).toEqual(filled.frameMm);
  expect(item.trimBoxMm).toEqual({ x: 10, y: 20, width: 100, height: 100 });

  item.placement = { ...item.placement!, bleedMode: 'trim-only' };
  const trimOnly = resolveProductImagePlacement(item, asset, { targetPpi: 600 });
  expect(trimOnly.frameMm).toEqual(item.trimBoxMm);
  expect(trimOnly.clipRectMm).toEqual(item.trimBoxMm);
});

test('resolves contain and cover without stretching source pixels', () => {
  const contain = resolveImagePlacement(placement('contain'), asset, { targetPpi: 600 });
  expect(contain.destinationRectMm.x).toBe(10);
  expect(contain.destinationRectMm.y).toBeCloseTo(36.6666667, 7);
  expect(contain.destinationRectMm.width).toBe(100);
  expect(contain.destinationRectMm.height).toBeCloseTo(66.6666667, 7);
  expect(contain.sourceRectPx).toEqual({ x: 0, y: 0, width: 3000, height: 2000 });

  const cover = resolveImagePlacement(placement('cover'), asset, { targetPpi: 600 });
  expect(cover.destinationRectMm).toEqual({ x: 10, y: 20, width: 100, height: 100 });
  expect(cover.usedSourceWidthPx).toBeCloseTo(2000, 8);
  expect(cover.usedSourceHeightPx).toBeCloseTo(2000, 8);
  expect(cover.sourceRectPx.x).toBeCloseTo(500, 8);
  expect(calculatePlacementEffectivePpi(cover)).toEqual({ x: 508, y: 508 });
});

test('maps a rotated cover crop back into raw source coordinates', () => {
  const rotated = { ...placement('cover'), rotationDeg: 90 as const };
  const result = resolveImagePlacement(rotated, asset, { targetPpi: 600 });
  expect(result.usedSourceWidthPx).toBeCloseTo(2000, 8);
  expect(result.usedSourceHeightPx).toBeCloseTo(2000, 8);
  expect(result.sourceRectPx).toEqual({ x: 500, y: 0, width: 2000, height: 2000 });
});

test('supports explicit stretch, pixel-100, and embedded physical size modes', () => {
  const stretch = resolveImagePlacement(placement('stretch'), asset, { targetPpi: 600 });
  expect(stretch.destinationRectMm).toEqual({ x: 10, y: 20, width: 100, height: 100 });

  const pixels = resolveImagePlacement(placement('pixel-100'), asset, { targetPpi: 600 });
  expect(pixels.destinationRectMm.width).toBeCloseTo(127, 8);
  expect(pixels.destinationRectMm.height).toBeCloseTo(84.6666667, 7);

  const physical = resolveImagePlacement(placement('physical-size'), asset, { targetPpi: 600 });
  expect(physical.destinationRectMm.width).toBeCloseTo(254, 8);
  expect(physical.destinationRectMm.height).toBeCloseTo(169.3333333, 7);
});
