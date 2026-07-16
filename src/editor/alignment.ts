import type { RectMm } from '@/domain/common';

export type AlignmentMode =
  'left' | 'horizontal-center' | 'right' | 'top' | 'vertical-center' | 'bottom';

export type CenterAxis = 'horizontal' | 'vertical';

const clone = (rect: RectMm): RectMm => ({ ...rect });

const selectionBounds = (rects: readonly RectMm[]) => {
  if (rects.length === 0) throw new RangeError('At least one rectangle is required');
  const left = Math.min(...rects.map((rect) => rect.x));
  const top = Math.min(...rects.map((rect) => rect.y));
  const right = Math.max(...rects.map((rect) => rect.x + rect.width));
  const bottom = Math.max(...rects.map((rect) => rect.y + rect.height));
  return { left, top, right, bottom };
};

/** Align immutable millimetre rectangles to the selected objects' outer bounds. */
export function alignRects(rects: readonly RectMm[], mode: AlignmentMode): RectMm[] {
  if (rects.length < 2) return rects.map(clone);
  const bounds = selectionBounds(rects);
  const centerX = (bounds.left + bounds.right) / 2;
  const centerY = (bounds.top + bounds.bottom) / 2;
  return rects.map((rect) => {
    if (mode === 'left') return { ...rect, x: bounds.left };
    if (mode === 'right') return { ...rect, x: bounds.right - rect.width };
    if (mode === 'horizontal-center') return { ...rect, x: centerX - rect.width / 2 };
    if (mode === 'top') return { ...rect, y: bounds.top };
    if (mode === 'bottom') return { ...rect, y: bounds.bottom - rect.height };
    return { ...rect, y: centerY - rect.height / 2 };
  });
}

/** Move a selection as one group so its outer bounds are centred in a target box. */
export function centerRectsInBounds(
  rects: readonly RectMm[],
  target: RectMm,
  axis: CenterAxis,
): RectMm[] {
  if (rects.length === 0) return [];
  const bounds = selectionBounds(rects);
  const delta =
    axis === 'horizontal'
      ? target.x + target.width / 2 - (bounds.left + bounds.right) / 2
      : target.y + target.height / 2 - (bounds.top + bounds.bottom) / 2;
  return rects.map((rect) =>
    axis === 'horizontal' ? { ...rect, x: rect.x + delta } : { ...rect, y: rect.y + delta },
  );
}

/** Equalize trim-to-trim gaps while keeping the outermost rectangles fixed. */
export function distributeRects(
  rects: readonly RectMm[],
  axis: 'horizontal' | 'vertical',
): RectMm[] {
  if (rects.length < 3) return rects.map(clone);
  const indexed = rects.map((rect, index) => ({ rect, index }));
  const sorted = indexed.sort((a, b) =>
    axis === 'horizontal' ? a.rect.x - b.rect.x : a.rect.y - b.rect.y,
  );
  const first = sorted[0]!.rect;
  const last = sorted.at(-1)!.rect;
  const span =
    axis === 'horizontal' ? last.x + last.width - first.x : last.y + last.height - first.y;
  const occupied = sorted.reduce(
    (sum, { rect }) => sum + (axis === 'horizontal' ? rect.width : rect.height),
    0,
  );
  const gap = (span - occupied) / (sorted.length - 1);
  let cursor = axis === 'horizontal' ? first.x : first.y;
  const result = rects.map(clone);
  sorted.forEach(({ rect, index }) => {
    result[index] = axis === 'horizontal' ? { ...rect, x: cursor } : { ...rect, y: cursor };
    cursor += (axis === 'horizontal' ? rect.width : rect.height) + gap;
  });
  return result;
}
