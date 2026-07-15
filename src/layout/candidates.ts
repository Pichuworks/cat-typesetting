import type { FixedSizeCandidate, FixedSizeLayoutInput, LayoutRowSpec } from './types';

const SMALL_ENUMERATION_LIMIT = 8;

const compositions = (total: number): number[][] => {
  const output: number[][] = [];
  const visit = (remaining: number, current: number[]) => {
    if (remaining === 0) {
      output.push(current);
      return;
    }
    for (let count = 1; count <= remaining; count += 1) {
      visit(remaining - count, [...current, count]);
    }
  };
  visit(total, []);
  return output;
};

const rowOrientationVariants = (counts: readonly number[], allowRotation: boolean) => {
  const output: LayoutRowSpec[][] = [];
  const visit = (index: number, rows: LayoutRowSpec[]) => {
    const count = counts[index];
    if (count === undefined) {
      output.push(rows);
      return;
    }
    const maximum = allowRotation ? count : 0;
    for (let rotatedCount = 0; rotatedCount <= maximum; rotatedCount += 1) {
      visit(index + 1, [...rows, { count, rotatedCount }]);
    }
  };
  visit(0, []);
  return output;
};

const gridRows = (quantity: number, columns: number): LayoutRowSpec[] => {
  const rows: LayoutRowSpec[] = [];
  let remaining = quantity;
  while (remaining > 0) {
    const count = Math.min(columns, remaining);
    rows.push({ count, rotatedCount: 0 });
    remaining -= count;
  }
  return rows;
};

const rowDimensions = (input: FixedSizeLayoutInput, row: LayoutRowSpec, scale: number) => {
  const normalCount = row.count - row.rotatedCount;
  const itemWidth =
    (normalCount * input.trimWidthMm + row.rotatedCount * input.trimHeightMm) * scale;
  const itemHeight =
    row.rotatedCount === 0
      ? input.trimHeightMm * scale
      : normalCount === 0
        ? input.trimWidthMm * scale
        : Math.max(input.trimWidthMm, input.trimHeightMm) * scale;
  return {
    width: itemWidth + Math.max(0, row.count - 1) * input.gapMm,
    itemWidth,
    height: itemHeight,
  };
};

export const maximumCandidateScale = (
  input: FixedSizeLayoutInput,
  rows: readonly LayoutRowSpec[],
) => {
  const widthScales = rows.map((row) => {
    const dimensions = rowDimensions(input, row, 1);
    const widthForItems = input.boundsMm.width - Math.max(0, row.count - 1) * input.gapMm;
    return widthForItems / dimensions.itemWidth;
  });
  const unscaledRowHeight = rows.reduce((sum, row) => sum + rowDimensions(input, row, 1).height, 0);
  const heightForItems = input.boundsMm.height - Math.max(0, rows.length - 1) * input.gapMm;
  return Math.max(0, Math.min(...widthScales, heightForItems / unscaledRowHeight, 1));
};

export const materializeCandidate = (
  input: FixedSizeLayoutInput,
  rows: readonly LayoutRowSpec[],
  scale: number,
): FixedSizeCandidate => {
  const dimensions = rows.map((row) => rowDimensions(input, row, scale));
  const requiredWidthMm = Math.max(...dimensions.map((value) => value.width));
  const requiredHeightMm =
    dimensions.reduce((sum, value) => sum + value.height, 0) +
    Math.max(0, rows.length - 1) * input.gapMm;
  const originX = input.boundsMm.x + Math.max(0, (input.boundsMm.width - requiredWidthMm) / 2);
  const originY = input.boundsMm.y + Math.max(0, (input.boundsMm.height - requiredHeightMm) / 2);
  let y = originY;
  let itemIndex = 0;
  const placements = rows.flatMap((row, rowIndex) => {
    const rowDimension = dimensions[rowIndex];
    if (rowDimension === undefined) return [];
    let x = originX + (requiredWidthMm - rowDimension.width) / 2;
    const rowPlacements = Array.from({ length: row.count }, (_, index) => {
      const rotated = index >= row.count - row.rotatedCount;
      const width = (rotated ? input.trimHeightMm : input.trimWidthMm) * scale;
      const height = (rotated ? input.trimWidthMm : input.trimHeightMm) * scale;
      const placement = {
        itemId: input.itemIds?.[itemIndex] ?? `item-${itemIndex + 1}`,
        rectMm: { x, y, width, height },
        rotationDeg: rotated ? (90 as const) : (0 as const),
        scale,
      };
      itemIndex += 1;
      x += width + input.gapMm;
      return placement;
    });
    y += rowDimension.height + input.gapMm;
    return rowPlacements;
  });
  const serializedOrder = rows.map((row) => `${row.count}:${row.rotatedCount}`).join('|');
  return { rows, scale, requiredWidthMm, requiredHeightMm, placements, serializedOrder };
};

/** Enumerate deterministic shelf candidates without changing requested product size. */
export function enumerateFixedSizeCandidates(input: FixedSizeLayoutInput): FixedSizeCandidate[] {
  const rowSets: LayoutRowSpec[][] = [];
  if (input.quantity <= SMALL_ENUMERATION_LIMIT) {
    compositions(input.quantity).forEach((counts) => {
      rowSets.push(...rowOrientationVariants(counts, input.allowRotation));
    });
  } else {
    for (let columns = 1; columns <= input.quantity; columns += 1) {
      const normal = gridRows(input.quantity, columns);
      rowSets.push(normal);
      if (input.allowRotation) {
        rowSets.push(normal.map((row) => ({ ...row, rotatedCount: row.count })));
      }
    }
  }

  const seen = new Set<string>();
  return rowSets.flatMap((rows) => {
    const key = rows.map((row) => `${row.count}:${row.rotatedCount}`).join('|');
    if (seen.has(key)) return [];
    seen.add(key);
    return [materializeCandidate(input, rows, 1)];
  });
}
