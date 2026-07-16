import type { RectMm } from '@/domain/common';
import type { CutPlan, LayoutDiagnostic, LayoutPlacement, LayoutResult } from '@/domain/layout';
import type { MixedSizeLayoutGroupInput, MixedSizeLayoutInput } from './types';

const EPSILON_MM = 1e-9;

interface PackedItem {
  itemId: string;
  groupId: string;
  groupName: string;
  trimWidthMm: number;
  trimHeightMm: number;
  allowRotation: boolean;
  order: number;
}

interface Orientation {
  widthMm: number;
  heightMm: number;
  rotationDeg: 0 | 90;
}

interface PackingCandidate {
  containerId?: number;
  containerIndex?: number;
  orientation: Orientation;
  areaWaste: number;
  shortSideWaste: number;
  longSideWaste: number;
  x: number;
  y: number;
}

interface FreeNode {
  type: 'free';
  id: number;
  boundsMm: RectMm;
}

interface ItemNode {
  type: 'item';
  itemId: string;
  boundsMm: RectMm;
}

interface SplitNode {
  type: 'split';
  direction: 'horizontal' | 'vertical';
  positionMm: number;
  boundsMm: RectMm;
  first: GuillotineNode;
  second: GuillotineNode;
}

type GuillotineNode = FreeNode | ItemNode | SplitNode;

interface PackingOutcome {
  placements: LayoutPlacement[];
  failedItems: PackedItem[];
  cutPlan?: CutPlan;
}

/** Stable placeholder used before a project command assigns persistent item IDs. */
export const mixedLayoutItemId = (groupId: string, index: number) =>
  `mixed-${groupId}-${index + 1}`;

const validateBounds = (bounds: RectMm) => {
  if (
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width <= 0 ||
    bounds.height <= 0
  ) {
    throw new RangeError('Mixed layout bounds must be finite with positive dimensions');
  }
};

const validateGroup = (group: MixedSizeLayoutGroupInput) => {
  if (
    group.id.trim().length === 0 ||
    group.name.trim().length === 0 ||
    !Number.isFinite(group.trimWidthMm) ||
    !Number.isFinite(group.trimHeightMm) ||
    group.trimWidthMm <= 0 ||
    group.trimHeightMm <= 0 ||
    !Number.isInteger(group.quantity) ||
    group.quantity < 1
  ) {
    throw new RangeError('Mixed layout groups require names, positive sizes and quantities');
  }
  if (
    group.itemIds !== undefined &&
    (group.itemIds.length !== group.quantity ||
      new Set(group.itemIds).size !== group.itemIds.length)
  ) {
    throw new RangeError('Mixed layout item IDs must be unique and match their group quantity');
  }
};

const expandGroups = (groups: readonly MixedSizeLayoutGroupInput[]): PackedItem[] => {
  if (groups.length === 0) throw new RangeError('Mixed layout requires at least one group');
  const groupIds = new Set<string>();
  const itemIds = new Set<string>();
  let order = 0;
  const items = groups.flatMap((group) => {
    validateGroup(group);
    if (groupIds.has(group.id))
      throw new RangeError(`Duplicate mixed layout group ID: ${group.id}`);
    groupIds.add(group.id);
    return Array.from({ length: group.quantity }, (_, index): PackedItem => {
      const itemId = group.itemIds?.[index] ?? mixedLayoutItemId(group.id, index);
      if (itemIds.has(itemId)) throw new RangeError(`Duplicate mixed layout item ID: ${itemId}`);
      itemIds.add(itemId);
      return {
        itemId,
        groupId: group.id,
        groupName: group.name,
        trimWidthMm: group.trimWidthMm,
        trimHeightMm: group.trimHeightMm,
        allowRotation: group.allowRotation,
        order: order++,
      };
    });
  });
  return items.sort((a, b) => {
    const areaDifference = b.trimWidthMm * b.trimHeightMm - a.trimWidthMm * a.trimHeightMm;
    if (Math.abs(areaDifference) > EPSILON_MM) return areaDifference;
    const longestDifference =
      Math.max(b.trimWidthMm, b.trimHeightMm) - Math.max(a.trimWidthMm, a.trimHeightMm);
    if (Math.abs(longestDifference) > EPSILON_MM) return longestDifference;
    return a.order - b.order;
  });
};

const orientationsFor = (item: PackedItem): Orientation[] => {
  const ordinary: Orientation = {
    widthMm: item.trimWidthMm,
    heightMm: item.trimHeightMm,
    rotationDeg: 0,
  };
  return item.allowRotation && Math.abs(item.trimWidthMm - item.trimHeightMm) > EPSILON_MM
    ? [
        ordinary,
        {
          widthMm: item.trimHeightMm,
          heightMm: item.trimWidthMm,
          rotationDeg: 90,
        },
      ]
    : [ordinary];
};

const compareCandidate = (a: PackingCandidate, b: PackingCandidate) => {
  if (Math.abs(a.areaWaste - b.areaWaste) > EPSILON_MM) return a.areaWaste - b.areaWaste;
  if (Math.abs(a.shortSideWaste - b.shortSideWaste) > EPSILON_MM)
    return a.shortSideWaste - b.shortSideWaste;
  if (Math.abs(a.longSideWaste - b.longSideWaste) > EPSILON_MM)
    return a.longSideWaste - b.longSideWaste;
  if (Math.abs(a.y - b.y) > EPSILON_MM) return a.y - b.y;
  if (Math.abs(a.x - b.x) > EPSILON_MM) return a.x - b.x;
  return a.orientation.rotationDeg - b.orientation.rotationDeg;
};

const candidateFor = (
  container: RectMm,
  orientation: Orientation,
  gapMm: number,
): PackingCandidate | undefined => {
  const footprintWidth = orientation.widthMm + gapMm;
  const footprintHeight = orientation.heightMm + gapMm;
  const widthWaste = container.width - footprintWidth;
  const heightWaste = container.height - footprintHeight;
  if (widthWaste < -EPSILON_MM || heightWaste < -EPSILON_MM) return undefined;
  return {
    orientation,
    areaWaste: container.width * container.height - footprintWidth * footprintHeight,
    shortSideWaste: Math.min(widthWaste, heightWaste),
    longSideWaste: Math.max(widthWaste, heightWaste),
    x: container.x,
    y: container.y,
  };
};

const collectFreeNodes = (node: GuillotineNode, target: FreeNode[] = []): FreeNode[] => {
  if (node.type === 'free') target.push(node);
  if (node.type === 'split') {
    collectFreeNodes(node.first, target);
    collectFreeNodes(node.second, target);
  }
  return target;
};

const replaceFreeNode = (
  node: GuillotineNode,
  targetId: number,
  replacement: GuillotineNode,
): GuillotineNode => {
  if (node.type === 'free') return node.id === targetId ? replacement : node;
  if (node.type === 'item') return node;
  return {
    ...node,
    first: replaceFreeNode(node.first, targetId, replacement),
    second: replaceFreeNode(node.second, targetId, replacement),
  };
};

const splitFreeNode = (
  free: FreeNode,
  itemId: string,
  footprintWidth: number,
  footprintHeight: number,
  nextId: () => number,
): GuillotineNode => {
  const { x, y, width, height } = free.boundsMm;
  const remainingWidth = Math.max(0, width - footprintWidth);
  const remainingHeight = Math.max(0, height - footprintHeight);
  const item: ItemNode = {
    type: 'item',
    itemId,
    boundsMm: { x, y, width: footprintWidth, height: footprintHeight },
  };
  if (remainingWidth <= EPSILON_MM && remainingHeight <= EPSILON_MM) return item;
  if (remainingWidth <= EPSILON_MM) {
    return {
      type: 'split',
      direction: 'horizontal',
      positionMm: y + footprintHeight,
      boundsMm: { ...free.boundsMm },
      first: item,
      second: {
        type: 'free',
        id: nextId(),
        boundsMm: { x, y: y + footprintHeight, width, height: remainingHeight },
      },
    };
  }
  if (remainingHeight <= EPSILON_MM) {
    return {
      type: 'split',
      direction: 'vertical',
      positionMm: x + footprintWidth,
      boundsMm: { ...free.boundsMm },
      first: item,
      second: {
        type: 'free',
        id: nextId(),
        boundsMm: { x: x + footprintWidth, y, width: remainingWidth, height },
      },
    };
  }
  if (remainingWidth > remainingHeight) {
    const occupiedColumn: SplitNode = {
      type: 'split',
      direction: 'horizontal',
      positionMm: y + footprintHeight,
      boundsMm: { x, y, width: footprintWidth, height },
      first: item,
      second: {
        type: 'free',
        id: nextId(),
        boundsMm: {
          x,
          y: y + footprintHeight,
          width: footprintWidth,
          height: remainingHeight,
        },
      },
    };
    return {
      type: 'split',
      direction: 'vertical',
      positionMm: x + footprintWidth,
      boundsMm: { ...free.boundsMm },
      first: occupiedColumn,
      second: {
        type: 'free',
        id: nextId(),
        boundsMm: { x: x + footprintWidth, y, width: remainingWidth, height },
      },
    };
  }
  const occupiedRow: SplitNode = {
    type: 'split',
    direction: 'vertical',
    positionMm: x + footprintWidth,
    boundsMm: { x, y, width, height: footprintHeight },
    first: item,
    second: {
      type: 'free',
      id: nextId(),
      boundsMm: {
        x: x + footprintWidth,
        y,
        width: remainingWidth,
        height: footprintHeight,
      },
    },
  };
  return {
    type: 'split',
    direction: 'horizontal',
    positionMm: y + footprintHeight,
    boundsMm: { ...free.boundsMm },
    first: occupiedRow,
    second: {
      type: 'free',
      id: nextId(),
      boundsMm: { x, y: y + footprintHeight, width, height: remainingHeight },
    },
  };
};

interface CutPlanBuildResult {
  plan: CutPlan;
  itemCount: number;
}

const unionPlanBounds = (first: CutPlan, second: CutPlan): RectMm => {
  const x = Math.min(first.boundsMm.x, second.boundsMm.x);
  const y = Math.min(first.boundsMm.y, second.boundsMm.y);
  const right = Math.max(
    first.boundsMm.x + first.boundsMm.width,
    second.boundsMm.x + second.boundsMm.width,
  );
  const bottom = Math.max(
    first.boundsMm.y + first.boundsMm.height,
    second.boundsMm.y + second.boundsMm.height,
  );
  return { x, y, width: right - x, height: bottom - y };
};

const toCutPlan = (
  node: GuillotineNode,
  channelWidthMm: number,
): CutPlanBuildResult | undefined => {
  if (node.type === 'item') {
    return {
      itemCount: 1,
      plan: {
        type: 'leaf',
        itemIds: [node.itemId],
        boundsMm: {
          ...node.boundsMm,
          width: node.boundsMm.width - channelWidthMm,
          height: node.boundsMm.height - channelWidthMm,
        },
      },
    };
  }
  if (node.type === 'free') return undefined;
  const first = toCutPlan(node.first, channelWidthMm);
  const second = toCutPlan(node.second, channelWidthMm);
  if (first === undefined) return second;
  if (second === undefined) return first;
  return {
    itemCount: first.itemCount + second.itemCount,
    plan: {
      type: 'cut',
      direction: node.direction,
      positionMm: node.positionMm - channelWidthMm,
      ...(channelWidthMm > EPSILON_MM && { channelWidthMm }),
      boundsMm: unionPlanBounds(first.plan, second.plan),
      first: first.plan,
      second: second.plan,
    },
  };
};

const packGuillotine = (
  items: readonly PackedItem[],
  virtualBounds: RectMm,
  gapMm: number,
): PackingOutcome => {
  let nodeId = 1;
  const nextId = () => nodeId++;
  let root: GuillotineNode = { type: 'free', id: nextId(), boundsMm: { ...virtualBounds } };
  const placements: LayoutPlacement[] = [];
  const failedItems: PackedItem[] = [];
  for (const item of items) {
    const candidates = collectFreeNodes(root).flatMap((free) =>
      orientationsFor(item).flatMap((orientation) => {
        const candidate = candidateFor(free.boundsMm, orientation, gapMm);
        return candidate === undefined ? [] : [{ ...candidate, containerId: free.id }];
      }),
    );
    const best = candidates.sort(compareCandidate)[0];
    if (best?.containerId === undefined) {
      failedItems.push(item);
      continue;
    }
    const free = collectFreeNodes(root).find((candidate) => candidate.id === best.containerId);
    if (free === undefined) throw new Error('Selected Guillotine free node disappeared');
    root = replaceFreeNode(
      root,
      free.id,
      splitFreeNode(
        free,
        item.itemId,
        best.orientation.widthMm + gapMm,
        best.orientation.heightMm + gapMm,
        nextId,
      ),
    );
    placements.push({
      itemId: item.itemId,
      rectMm: {
        x: free.boundsMm.x,
        y: free.boundsMm.y,
        width: best.orientation.widthMm,
        height: best.orientation.heightMm,
      },
      rotationDeg: best.orientation.rotationDeg,
      scale: 1,
    });
  }
  const cutPlan = failedItems.length === 0 ? toCutPlan(root, gapMm)?.plan : undefined;
  return {
    placements,
    failedItems,
    ...(cutPlan !== undefined && { cutPlan }),
  };
};

const intersects = (a: RectMm, b: RectMm) =>
  a.x < b.x + b.width - EPSILON_MM &&
  a.x + a.width > b.x + EPSILON_MM &&
  a.y < b.y + b.height - EPSILON_MM &&
  a.y + a.height > b.y + EPSILON_MM;

const contains = (outer: RectMm, inner: RectMm) =>
  inner.x >= outer.x - EPSILON_MM &&
  inner.y >= outer.y - EPSILON_MM &&
  inner.x + inner.width <= outer.x + outer.width + EPSILON_MM &&
  inner.y + inner.height <= outer.y + outer.height + EPSILON_MM;

const positiveRect = (rect: RectMm) => rect.width > EPSILON_MM && rect.height > EPSILON_MM;

const splitMaxRectsFree = (free: RectMm, used: RectMm): RectMm[] => {
  if (!intersects(free, used)) return [free];
  const result: RectMm[] = [];
  const freeRight = free.x + free.width;
  const freeBottom = free.y + free.height;
  const usedRight = used.x + used.width;
  const usedBottom = used.y + used.height;
  if (used.x > free.x + EPSILON_MM)
    result.push({ x: free.x, y: free.y, width: used.x - free.x, height: free.height });
  if (usedRight < freeRight - EPSILON_MM)
    result.push({ x: usedRight, y: free.y, width: freeRight - usedRight, height: free.height });
  if (used.y > free.y + EPSILON_MM)
    result.push({ x: free.x, y: free.y, width: free.width, height: used.y - free.y });
  if (usedBottom < freeBottom - EPSILON_MM)
    result.push({ x: free.x, y: usedBottom, width: free.width, height: freeBottom - usedBottom });
  return result.filter(positiveRect);
};

const pruneFreeRects = (rects: readonly RectMm[]): RectMm[] =>
  rects
    .filter(
      (rect, index) =>
        !rects.some(
          (candidate, candidateIndex) =>
            candidateIndex !== index &&
            contains(candidate, rect) &&
            (!contains(rect, candidate) || candidateIndex < index),
        ),
    )
    .sort((a, b) => a.y - b.y || a.x - b.x || a.width - b.width || a.height - b.height);

const packMaxRects = (
  items: readonly PackedItem[],
  virtualBounds: RectMm,
  gapMm: number,
): PackingOutcome => {
  let freeRects: RectMm[] = [{ ...virtualBounds }];
  const placements: LayoutPlacement[] = [];
  const failedItems: PackedItem[] = [];
  for (const item of items) {
    const candidates = freeRects.flatMap((free, containerIndex) =>
      orientationsFor(item).flatMap((orientation) => {
        const candidate = candidateFor(free, orientation, gapMm);
        return candidate === undefined ? [] : [{ ...candidate, containerIndex }];
      }),
    );
    const best = candidates.sort(compareCandidate)[0];
    if (best?.containerIndex === undefined) {
      failedItems.push(item);
      continue;
    }
    const used: RectMm = {
      x: best.x,
      y: best.y,
      width: best.orientation.widthMm + gapMm,
      height: best.orientation.heightMm + gapMm,
    };
    freeRects = pruneFreeRects(freeRects.flatMap((free) => splitMaxRectsFree(free, used)));
    placements.push({
      itemId: item.itemId,
      rectMm: {
        x: used.x,
        y: used.y,
        width: best.orientation.widthMm,
        height: best.orientation.heightMm,
      },
      rotationDeg: best.orientation.rotationDeg,
      scale: 1,
    });
  }
  return { placements, failedItems };
};

const unionBounds = (placements: readonly LayoutPlacement[], fallback: RectMm): RectMm => {
  if (placements.length === 0) return { ...fallback };
  const x = Math.min(...placements.map((placement) => placement.rectMm.x));
  const y = Math.min(...placements.map((placement) => placement.rectMm.y));
  const right = Math.max(
    ...placements.map((placement) => placement.rectMm.x + placement.rectMm.width),
  );
  const bottom = Math.max(
    ...placements.map((placement) => placement.rectMm.y + placement.rectMm.height),
  );
  return { x, y, width: right - x, height: bottom - y };
};

const diagnosticsFor = (
  input: MixedSizeLayoutInput,
  outcome: PackingOutcome,
  itemCount: number,
): LayoutDiagnostic[] => {
  if (outcome.failedItems.length > 0) {
    const names = [...new Set(outcome.failedItems.map((item) => item.groupName))].join('、');
    return [
      {
        severity: 'error',
        code: 'MIXED_LAYOUT_UNPLACED',
        message: `混合拼版无法按原尺寸放下全部成品：已放置 ${outcome.placements.length}/${itemCount}，未放置组别：${names}。`,
        relatedItemIds: outcome.failedItems.map((item) => item.itemId),
      },
    ];
  }
  const diagnostics: LayoutDiagnostic[] = [
    {
      severity: 'info',
      code:
        input.optimization === 'cut-efficiency'
          ? 'MIXED_GUILLOTINE_APPLIED'
          : 'MIXED_MAXRECTS_APPLIED',
      message:
        input.optimization === 'cut-efficiency'
          ? `已使用 Guillotine 裁切效率策略放置 ${itemCount} 个成品。`
          : `已使用 MaxRects 纸张利用率策略放置 ${itemCount} 个成品。`,
    },
  ];
  if (input.optimization === 'cut-efficiency' && input.gapMm > EPSILON_MM) {
    diagnostics.push({
      severity: 'info',
      code: 'CUT_CHANNEL_PLAN_APPLIED',
      message: `已生成双刀 Guillotine 切序；每个分割位置移除 ${input.gapMm.toFixed(2)} mm 裁切通道。`,
    });
  }
  return diagnostics;
};

/** Pack mixed physical sizes with deterministic Guillotine or MaxRects heuristics. */
export function layoutMixedSize(input: MixedSizeLayoutInput): LayoutResult {
  validateBounds(input.boundsMm);
  if (!Number.isFinite(input.gapMm) || input.gapMm < 0)
    throw new RangeError('Mixed layout gap must be finite and non-negative');
  const items = expandGroups(input.groups);
  const virtualBounds: RectMm = {
    ...input.boundsMm,
    width: input.boundsMm.width + input.gapMm,
    height: input.boundsMm.height + input.gapMm,
  };
  const outcome =
    input.optimization === 'cut-efficiency'
      ? packGuillotine(items, virtualBounds, input.gapMm)
      : packMaxRects(items, virtualBounds, input.gapMm);
  const geometricFit = outcome.failedItems.length === 0;
  const orderByItemId = new Map(items.map((item) => [item.itemId, item.order]));
  const placements = [...outcome.placements].sort((a, b) => {
    const aOrder = orderByItemId.get(a.itemId) ?? 0;
    const bOrder = orderByItemId.get(b.itemId) ?? 0;
    return aOrder - bOrder;
  });
  const usedArea = placements.reduce(
    (area, placement) => area + placement.rectMm.width * placement.rectMm.height,
    0,
  );
  const failedFallback = outcome.failedItems[0];
  const requiredBoundsMm = unionBounds(
    placements,
    failedFallback === undefined
      ? input.boundsMm
      : {
          x: input.boundsMm.x,
          y: input.boundsMm.y,
          width: failedFallback.trimWidthMm,
          height: failedFallback.trimHeightMm,
        },
  );
  return {
    success: geometricFit,
    geometricFit,
    processingFit: geometricFit,
    utilization: Math.min(1, usedArea / (input.boundsMm.width * input.boundsMm.height)),
    scaleApplied: 1,
    requiredBoundsMm,
    availableBoundsMm: { ...input.boundsMm },
    diagnostics: diagnosticsFor(input, outcome, items.length),
    placements,
    ...(outcome.cutPlan !== undefined && { cutPlan: outcome.cutPlan }),
  };
}
