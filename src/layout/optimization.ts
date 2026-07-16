import type { RectMm } from '@/domain/common';
import type { LayoutPlacement, LayoutResult } from '@/domain/layout';
import type {
  MaximumQuantityLayoutInput,
  MaximumSizeLayoutInput,
  MaximumSizeLayoutResult,
} from './types';

const EPSILON = 1e-9;
const BINARY_SEARCH_STEPS = 80;

interface RowCapacity {
  rotated: boolean;
  columns: number;
  itemWidthMm: number;
  itemHeightMm: number;
}

interface PackingRow {
  rotated: boolean;
  count: number;
}

interface PackingPlan {
  rows: PackingRow[];
  capacity: number;
  requiredWidthMm: number;
  requiredHeightMm: number;
  serializedOrder: string;
}

const requireBounds = (bounds: RectMm) => {
  if (
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  ) {
    throw new RangeError('Optimization bounds must be finite and positive');
  }
};

const requirePositive = (value: number, label: string) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${label} must be positive`);
};

const requireGap = (gapMm: number) => {
  if (!Number.isFinite(gapMm) || gapMm < 0) {
    throw new RangeError('Optimization gap must be finite and non-negative');
  }
};

const rowCapacities = (
  boundsMm: RectMm,
  trimWidthMm: number,
  trimHeightMm: number,
  gapMm: number,
  allowRotation: boolean,
): RowCapacity[] => {
  const orientations = [
    { rotated: false, itemWidthMm: trimWidthMm, itemHeightMm: trimHeightMm },
    ...(allowRotation && Math.abs(trimWidthMm - trimHeightMm) > EPSILON
      ? [{ rotated: true, itemWidthMm: trimHeightMm, itemHeightMm: trimWidthMm }]
      : []),
  ];
  return orientations.flatMap((orientation) => {
    const columns = Math.floor(
      (boundsMm.width + gapMm + EPSILON) / (orientation.itemWidthMm + gapMm),
    );
    return columns < 1 ? [] : [{ ...orientation, columns }];
  });
};

const rowWidth = (row: PackingRow, capacities: readonly RowCapacity[], gapMm: number) => {
  const capacity = capacities.find((candidate) => candidate.rotated === row.rotated);
  if (capacity === undefined) throw new Error('Packing row has no matching orientation');
  return row.count * capacity.itemWidthMm + Math.max(0, row.count - 1) * gapMm;
};

const measureRows = (
  rows: readonly PackingRow[],
  capacities: readonly RowCapacity[],
  gapMm: number,
) => {
  const widths = rows.map((row) => rowWidth(row, capacities, gapMm));
  const heights = rows.map((row) => {
    const capacity = capacities.find((candidate) => candidate.rotated === row.rotated);
    if (capacity === undefined) throw new Error('Packing row has no matching orientation');
    return capacity.itemHeightMm;
  });
  return {
    width: widths.length === 0 ? 0 : Math.max(...widths),
    height:
      heights.reduce((sum, height) => sum + height, 0) + Math.max(0, heights.length - 1) * gapMm,
  };
};

const createPlan = (
  rows: PackingRow[],
  capacities: readonly RowCapacity[],
  gapMm: number,
): PackingPlan => {
  const measured = measureRows(rows, capacities, gapMm);
  return {
    rows,
    capacity: rows.reduce((sum, row) => sum + row.count, 0),
    requiredWidthMm: measured.width,
    requiredHeightMm: measured.height,
    serializedOrder: rows.map((row) => `${row.rotated ? 'r' : 'n'}:${row.count}`).join('|'),
  };
};

const maximumRows = (boundsHeightMm: number, rowHeightMm: number, gapMm: number) =>
  Math.max(0, Math.floor((boundsHeightMm + gapMm + EPSILON) / (rowHeightMm + gapMm)));

const compareMaximumPlans = (first: PackingPlan, second: PackingPlan) =>
  second.capacity - first.capacity ||
  first.rows.length - second.rows.length ||
  first.requiredHeightMm - second.requiredHeightMm ||
  first.requiredWidthMm - second.requiredWidthMm ||
  first.serializedOrder.localeCompare(second.serializedOrder);

const maximumCapacityPlan = (
  boundsMm: RectMm,
  capacities: readonly RowCapacity[],
  gapMm: number,
): PackingPlan | undefined => {
  const normal = capacities.find((capacity) => !capacity.rotated);
  const rotated = capacities.find((capacity) => capacity.rotated);
  if (normal === undefined && rotated === undefined) return undefined;
  const normalLimit =
    normal === undefined ? 0 : maximumRows(boundsMm.height, normal.itemHeightMm, gapMm);
  const candidates: PackingPlan[] = [];
  for (let normalRows = 0; normalRows <= normalLimit; normalRows += 1) {
    const usedNormalHeight =
      normal === undefined || normalRows === 0
        ? 0
        : normalRows * normal.itemHeightMm + Math.max(0, normalRows - 1) * gapMm;
    const remainingHeight =
      boundsMm.height - usedNormalHeight - (normalRows > 0 && rotated !== undefined ? gapMm : 0);
    const rotatedRows =
      rotated === undefined || remainingHeight < rotated.itemHeightMm - EPSILON
        ? 0
        : maximumRows(remainingHeight, rotated.itemHeightMm, gapMm);
    const rows = [
      ...Array.from({ length: normalRows }, () => ({
        rotated: false,
        count: normal?.columns ?? 0,
      })),
      ...Array.from({ length: rotatedRows }, () => ({
        rotated: true,
        count: rotated?.columns ?? 0,
      })),
    ].filter((row) => row.count > 0);
    if (rows.length > 0) candidates.push(createPlan(rows, capacities, gapMm));
  }
  if (normal === undefined && rotated !== undefined) {
    const count = maximumRows(boundsMm.height, rotated.itemHeightMm, gapMm);
    if (count > 0) {
      candidates.push(
        createPlan(
          Array.from({ length: count }, () => ({ rotated: true, count: rotated.columns })),
          capacities,
          gapMm,
        ),
      );
    }
  }
  return candidates.sort(compareMaximumPlans)[0];
};

const compareExactPlans = (first: PackingPlan, second: PackingPlan) =>
  first.rows.length - second.rows.length ||
  first.requiredHeightMm - second.requiredHeightMm ||
  first.requiredWidthMm - second.requiredWidthMm ||
  first.serializedOrder.localeCompare(second.serializedOrder);

const exactQuantityPlan = (
  boundsMm: RectMm,
  capacities: readonly RowCapacity[],
  gapMm: number,
  quantity: number,
): PackingPlan | undefined => {
  const normal = capacities.find((capacity) => !capacity.rotated);
  const rotated = capacities.find((capacity) => capacity.rotated);
  if (normal === undefined && rotated === undefined) return undefined;
  const normalLimit =
    normal === undefined
      ? 0
      : Math.min(
          Math.ceil(quantity / normal.columns),
          maximumRows(boundsMm.height, normal.itemHeightMm, gapMm),
        );
  const candidates: PackingPlan[] = [];
  for (let normalRows = 0; normalRows <= normalLimit; normalRows += 1) {
    const normalCapacity = normalRows * (normal?.columns ?? 0);
    const remainingItems = Math.max(0, quantity - normalCapacity);
    const rotatedRows =
      remainingItems === 0
        ? 0
        : rotated === undefined
          ? Number.POSITIVE_INFINITY
          : Math.ceil(remainingItems / rotated.columns);
    if (!Number.isFinite(rotatedRows)) continue;
    const rows: PackingRow[] = [];
    let unplaced = quantity;
    for (let index = 0; index < normalRows && unplaced > 0; index += 1) {
      const count = Math.min(normal?.columns ?? 0, unplaced);
      if (count > 0) rows.push({ rotated: false, count });
      unplaced -= count;
    }
    for (let index = 0; index < rotatedRows && unplaced > 0; index += 1) {
      const count = Math.min(rotated?.columns ?? 0, unplaced);
      if (count > 0) rows.push({ rotated: true, count });
      unplaced -= count;
    }
    if (unplaced > 0 || rows.length === 0) continue;
    const plan = createPlan(rows, capacities, gapMm);
    if (
      plan.requiredWidthMm <= boundsMm.width + EPSILON &&
      plan.requiredHeightMm <= boundsMm.height + EPSILON
    ) {
      candidates.push(plan);
    }
  }
  return candidates.sort(compareExactPlans)[0];
};

const materialize = (
  boundsMm: RectMm,
  plan: PackingPlan,
  capacities: readonly RowCapacity[],
  gapMm: number,
  itemIds?: readonly string[],
): LayoutPlacement[] => {
  const originY = boundsMm.y + Math.max(0, (boundsMm.height - plan.requiredHeightMm) / 2);
  let y = originY;
  let itemIndex = 0;
  return plan.rows.flatMap((row) => {
    const capacity = capacities.find((candidate) => candidate.rotated === row.rotated);
    if (capacity === undefined) return [];
    const width = rowWidth(row, capacities, gapMm);
    let x = boundsMm.x + Math.max(0, (boundsMm.width - width) / 2);
    const placements = Array.from({ length: row.count }, () => {
      const placement: LayoutPlacement = {
        itemId: itemIds?.[itemIndex] ?? `item-${itemIndex + 1}`,
        rectMm: {
          x,
          y,
          width: capacity.itemWidthMm,
          height: capacity.itemHeightMm,
        },
        rotationDeg: row.rotated ? 90 : 0,
        scale: 1,
      };
      itemIndex += 1;
      x += capacity.itemWidthMm + gapMm;
      return placement;
    });
    y += capacity.itemHeightMm + gapMm;
    return placements;
  });
};

const emptyResult = (boundsMm: RectMm, code: string, message: string): LayoutResult => ({
  success: false,
  geometricFit: false,
  processingFit: false,
  utilization: 0,
  scaleApplied: 1,
  requiredBoundsMm: { x: boundsMm.x, y: boundsMm.y, width: 0, height: 0 },
  availableBoundsMm: { ...boundsMm },
  diagnostics: [{ severity: 'error', code, message }],
  placements: [],
});

/** Find the maximum fixed-size quantity using normal and rotated row combinations. */
export function layoutMaximumQuantity(input: MaximumQuantityLayoutInput): LayoutResult {
  requireBounds(input.boundsMm);
  requirePositive(input.trimWidthMm, 'Trim width');
  requirePositive(input.trimHeightMm, 'Trim height');
  requireGap(input.gapMm);
  const capacities = rowCapacities(
    input.boundsMm,
    input.trimWidthMm,
    input.trimHeightMm,
    input.gapMm,
    input.allowRotation,
  );
  const plan = maximumCapacityPlan(input.boundsMm, capacities, input.gapMm);
  if (plan === undefined || plan.capacity < 1) {
    return emptyResult(
      input.boundsMm,
      'MAXIMUM_QUANTITY_ZERO',
      '当前成品尺寸无法以 100% 物理尺寸放入可用区域。',
    );
  }
  const placements = materialize(input.boundsMm, plan, capacities, input.gapMm);
  const itemArea = input.trimWidthMm * input.trimHeightMm;
  return {
    success: true,
    geometricFit: true,
    processingFit: true,
    utilization: Math.min(
      1,
      (itemArea * placements.length) / (input.boundsMm.width * input.boundsMm.height),
    ),
    scaleApplied: 1,
    requiredBoundsMm: {
      x: input.boundsMm.x + Math.max(0, (input.boundsMm.width - plan.requiredWidthMm) / 2),
      y: input.boundsMm.y + Math.max(0, (input.boundsMm.height - plan.requiredHeightMm) / 2),
      width: plan.requiredWidthMm,
      height: plan.requiredHeightMm,
    },
    availableBoundsMm: { ...input.boundsMm },
    diagnostics: [
      {
        severity: 'info',
        code: 'MAXIMUM_QUANTITY_FOUND',
        message: `当前条件最多可放置 ${placements.length} 个成品。`,
        data: { quantity: placements.length },
      },
    ],
    placements,
  };
}

/** Find the largest unscaled Trim size for a quantity while preserving its aspect ratio. */
export function layoutMaximumSize(input: MaximumSizeLayoutInput): MaximumSizeLayoutResult {
  requireBounds(input.boundsMm);
  requirePositive(input.aspectRatio, 'Aspect ratio');
  requireGap(input.gapMm);
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new RangeError('Maximum-size quantity must be a positive integer');
  }
  if (
    input.itemIds !== undefined &&
    (input.itemIds.length !== input.quantity || new Set(input.itemIds).size !== input.quantity)
  ) {
    throw new RangeError('Maximum-size item IDs must be unique and match quantity');
  }
  const packingAt = (heightMm: number) => {
    const widthMm = heightMm * input.aspectRatio;
    const capacities = rowCapacities(
      input.boundsMm,
      widthMm,
      heightMm,
      input.gapMm,
      input.allowRotation,
    );
    const plan = exactQuantityPlan(input.boundsMm, capacities, input.gapMm, input.quantity);
    return { capacities, plan };
  };
  if (packingAt(EPSILON).plan === undefined) {
    return {
      trimWidthMm: 0,
      trimHeightMm: 0,
      layout: emptyResult(
        input.boundsMm,
        'MAXIMUM_SIZE_UNAVAILABLE',
        '当前数量与固定间距无法在可用区域内形成正尺寸成品。',
      ),
    };
  }

  let lower = EPSILON;
  let upper = 1;
  while (packingAt(upper).plan !== undefined) upper *= 2;
  for (let step = 0; step < BINARY_SEARCH_STEPS; step += 1) {
    const middle = (lower + upper) / 2;
    if (packingAt(middle).plan === undefined) upper = middle;
    else lower = middle;
  }
  const trimHeightMm = lower;
  const trimWidthMm = trimHeightMm * input.aspectRatio;
  const { capacities, plan } = packingAt(trimHeightMm);
  if (plan === undefined) throw new Error('Maximum-size packing disappeared after search');
  const placements = materialize(input.boundsMm, plan, capacities, input.gapMm, input.itemIds);
  return {
    trimWidthMm,
    trimHeightMm,
    layout: {
      success: true,
      geometricFit: true,
      processingFit: true,
      utilization: Math.min(
        1,
        (trimWidthMm * trimHeightMm * input.quantity) /
          (input.boundsMm.width * input.boundsMm.height),
      ),
      scaleApplied: 1,
      requiredBoundsMm: {
        x: input.boundsMm.x + Math.max(0, (input.boundsMm.width - plan.requiredWidthMm) / 2),
        y: input.boundsMm.y + Math.max(0, (input.boundsMm.height - plan.requiredHeightMm) / 2),
        width: plan.requiredWidthMm,
        height: plan.requiredHeightMm,
      },
      availableBoundsMm: { ...input.boundsMm },
      diagnostics: [
        {
          severity: 'info',
          code: 'MAXIMUM_SIZE_FOUND',
          message: `最大成品尺寸为 ${trimWidthMm.toFixed(2)} × ${trimHeightMm.toFixed(2)} mm。`,
          data: { trimWidthMm, trimHeightMm, quantity: input.quantity },
        },
      ],
      placements,
    },
  };
}
