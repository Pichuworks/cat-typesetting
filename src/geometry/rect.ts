import type { InsetsMm, RectMm } from '@/domain/common';

export const uniformInsets = (value: number): InsetsMm => ({
  top: value,
  right: value,
  bottom: value,
  left: value,
});

export const addInsets = (first: InsetsMm, second: InsetsMm): InsetsMm => ({
  top: first.top + second.top,
  right: first.right + second.right,
  bottom: first.bottom + second.bottom,
  left: first.left + second.left,
});

/** Rotate product-relative physical sides by one clockwise quarter turn. */
export const rotateInsetsClockwise = (insets: InsetsMm): InsetsMm => ({
  top: insets.left,
  right: insets.top,
  bottom: insets.right,
  left: insets.bottom,
});

export const insetRect = (rect: RectMm, insets: InsetsMm): RectMm => {
  const width = rect.width - insets.left - insets.right;
  const height = rect.height - insets.top - insets.bottom;
  if (width < 0 || height < 0) {
    throw new RangeError('Insets cannot produce a negative rectangle');
  }
  return {
    x: rect.x + insets.left,
    y: rect.y + insets.top,
    width,
    height,
  };
};

export const outsetRect = (rect: RectMm, insets: InsetsMm): RectMm => ({
  x: rect.x - insets.left,
  y: rect.y - insets.top,
  width: rect.width + insets.left + insets.right,
  height: rect.height + insets.top + insets.bottom,
});

export const centerRect = (container: RectMm, width: number, height: number): RectMm => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) {
    throw new RangeError('Centered dimensions must be finite and non-negative');
  }
  if (width > container.width || height > container.height) {
    throw new RangeError('Centered rectangle must fit inside its container');
  }
  return {
    x: container.x + (container.width - width) / 2,
    y: container.y + (container.height - height) / 2,
    width,
    height,
  };
};

export const containsRect = (container: RectMm, candidate: RectMm): boolean =>
  candidate.x >= container.x &&
  candidate.y >= container.y &&
  candidate.x + candidate.width <= container.x + container.width &&
  candidate.y + candidate.height <= container.y + container.height;

export const intersectsRect = (first: RectMm, second: RectMm): boolean =>
  first.x < second.x + second.width &&
  first.x + first.width > second.x &&
  first.y < second.y + second.height &&
  first.y + first.height > second.y;
