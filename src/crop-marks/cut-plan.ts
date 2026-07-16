import type { RectMm } from '@/domain/common';
import type { CutPlan, LayoutDiagnostic } from '@/domain/layout';
import type { CropMarkItem, CutPlanResult } from './types';

const EPSILON_MM = 1e-6;

interface CutCandidate {
  direction: 'horizontal' | 'vertical';
  positionMm: number;
  spanMm: number;
  first: CropMarkItem[];
  second: CropMarkItem[];
}

const unionBounds = (items: readonly CropMarkItem[]): RectMm => {
  const x = Math.min(...items.map((item) => item.trimBoxMm.x));
  const y = Math.min(...items.map((item) => item.trimBoxMm.y));
  const right = Math.max(...items.map((item) => item.trimBoxMm.x + item.trimBoxMm.width));
  const bottom = Math.max(...items.map((item) => item.trimBoxMm.y + item.trimBoxMm.height));
  return { x, y, width: right - x, height: bottom - y };
};

const unique = (values: readonly number[]) =>
  [...new Map(values.map((value) => [Math.round(value / EPSILON_MM), value])).values()].sort(
    (a, b) => a - b,
  );

const verticalCandidates = (items: readonly CropMarkItem[], bounds: RectMm): CutCandidate[] => {
  const positions = unique(
    items.flatMap((item) => [item.trimBoxMm.x, item.trimBoxMm.x + item.trimBoxMm.width]),
  ).filter(
    (position) =>
      position > bounds.x + EPSILON_MM && position < bounds.x + bounds.width - EPSILON_MM,
  );
  return positions.flatMap((positionMm) => {
    const first = items.filter(
      (item) => item.trimBoxMm.x + item.trimBoxMm.width <= positionMm + EPSILON_MM,
    );
    const second = items.filter((item) => item.trimBoxMm.x >= positionMm - EPSILON_MM);
    const classified = new Set([...first, ...second]);
    const sharedBoundary =
      first.some(
        (item) => Math.abs(item.trimBoxMm.x + item.trimBoxMm.width - positionMm) <= EPSILON_MM,
      ) && second.some((item) => Math.abs(item.trimBoxMm.x - positionMm) <= EPSILON_MM);
    if (
      first.length === 0 ||
      second.length === 0 ||
      classified.size !== items.length ||
      !sharedBoundary
    ) {
      return [];
    }
    return [{ direction: 'vertical' as const, positionMm, spanMm: bounds.height, first, second }];
  });
};

const horizontalCandidates = (items: readonly CropMarkItem[], bounds: RectMm): CutCandidate[] => {
  const positions = unique(
    items.flatMap((item) => [item.trimBoxMm.y, item.trimBoxMm.y + item.trimBoxMm.height]),
  ).filter(
    (position) =>
      position > bounds.y + EPSILON_MM && position < bounds.y + bounds.height - EPSILON_MM,
  );
  return positions.flatMap((positionMm) => {
    const first = items.filter(
      (item) => item.trimBoxMm.y + item.trimBoxMm.height <= positionMm + EPSILON_MM,
    );
    const second = items.filter((item) => item.trimBoxMm.y >= positionMm - EPSILON_MM);
    const classified = new Set([...first, ...second]);
    const sharedBoundary =
      first.some(
        (item) => Math.abs(item.trimBoxMm.y + item.trimBoxMm.height - positionMm) <= EPSILON_MM,
      ) && second.some((item) => Math.abs(item.trimBoxMm.y - positionMm) <= EPSILON_MM);
    if (
      first.length === 0 ||
      second.length === 0 ||
      classified.size !== items.length ||
      !sharedBoundary
    ) {
      return [];
    }
    return [{ direction: 'horizontal' as const, positionMm, spanMm: bounds.width, first, second }];
  });
};

const selectCut = (items: readonly CropMarkItem[], bounds: RectMm) =>
  [...verticalCandidates(items, bounds), ...horizontalCandidates(items, bounds)].sort((a, b) => {
    if (a.spanMm !== b.spanMm) return b.spanMm - a.spanMm;
    if (a.direction !== b.direction) return a.direction === 'vertical' ? -1 : 1;
    return a.positionMm - b.positionMm;
  })[0];

interface BuildResult {
  plan: CutPlan;
  complete: boolean;
}

const buildNode = (items: readonly CropMarkItem[]): BuildResult => {
  const boundsMm = unionBounds(items);
  if (items.length === 1) {
    return {
      complete: true,
      plan: { type: 'leaf', itemIds: [items[0]?.id ?? ''], boundsMm },
    };
  }
  const cut = selectCut(items, boundsMm);
  if (cut === undefined) {
    return {
      complete: false,
      plan: { type: 'leaf', itemIds: items.map((item) => item.id), boundsMm },
    };
  }
  const first = buildNode(cut.first);
  const second = buildNode(cut.second);
  return {
    complete: first.complete && second.complete,
    plan: {
      type: 'cut',
      direction: cut.direction,
      positionMm: cut.positionMm,
      boundsMm,
      first: first.plan,
      second: second.plan,
    },
  };
};

/** Build a deterministic guillotine plan for a common-cut rule grid. */
export function buildGridCutPlan(items: readonly CropMarkItem[]): CutPlanResult {
  if (items.length === 0) throw new RangeError('A cut plan requires at least one item');
  const result = buildNode(items);
  const diagnostics: LayoutDiagnostic[] = result.complete
    ? []
    : [
        {
          severity: 'warning',
          code: 'CUT_PLAN_INCOMPLETE',
          message: '当前布局无法仅用贯穿式共刀完成裁切；需要额外修边或人工制定切序。',
          relatedItemIds: items.map((item) => item.id),
        },
      ];
  return { ...result, diagnostics };
}

const coordinateLabel = (direction: 'horizontal' | 'vertical') =>
  direction === 'vertical' ? 'X' : 'Y';

const actionLabel = (direction: 'horizontal' | 'vertical') =>
  direction === 'vertical' ? '纵向切开' : '横向切开';

/** Format a pre-order cut sequence while retaining Paper-global positions. */
export function formatCutPlanSteps(plan: CutPlan, fractionDigits = 1): string[] {
  const steps: string[] = [];
  const visit = (node: CutPlan, region: string) => {
    if (node.type === 'leaf') return;
    const prefix = steps.length === 0 ? '从' : `${region}在`;
    steps.push(
      `${steps.length + 1}. ${prefix} ${coordinateLabel(node.direction)} = ${node.positionMm.toFixed(fractionDigits)} mm ${actionLabel(node.direction)}`,
    );
    if (node.channelWidthMm !== undefined) {
      const secondPositionMm = node.positionMm + node.channelWidthMm;
      steps.push(
        `${steps.length + 1}. 同一分割处再从 ${coordinateLabel(node.direction)} = ${secondPositionMm.toFixed(fractionDigits)} mm ${actionLabel(node.direction)}，移除 ${node.channelWidthMm.toFixed(fractionDigits)} mm 裁切通道`,
      );
    }
    const firstRegion = node.direction === 'vertical' ? '左侧区域' : '上方区域';
    const secondRegion = node.direction === 'vertical' ? '右侧区域' : '下方区域';
    visit(node.first, firstRegion);
    visit(node.second, secondRegion);
  };
  visit(plan, '整版');
  return steps;
}
