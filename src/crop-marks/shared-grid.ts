import type { RectMm } from '@/domain/common';
import type { CropMarkSpec, LayoutDiagnostic } from '@/domain/layout';
import { evaluateCropMarkFeasibility, type CropMarkBoundaryKind } from './feasibility';
import type { CropMarkItem, CropMarkResult, CropMarkSegment } from './types';

const KEY_EPSILON_MM = 1e-6;

const coordinateKey = (value: number) => Math.round(value / KEY_EPSILON_MM);

const uniqueCoordinates = (values: readonly number[]) => {
  const coordinates = new Map<number, number>();
  values.forEach((value) => {
    const key = coordinateKey(value);
    if (!coordinates.has(key)) coordinates.set(key, value);
  });
  return [...coordinates.values()].sort((a, b) => a - b);
};

const itemBounds = (items: readonly CropMarkItem[]): RectMm => {
  const left = Math.min(...items.map((item) => item.trimBoxMm.x));
  const top = Math.min(...items.map((item) => item.trimBoxMm.y));
  const right = Math.max(...items.map((item) => item.trimBoxMm.x + item.trimBoxMm.width));
  const bottom = Math.max(...items.map((item) => item.trimBoxMm.y + item.trimBoxMm.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
};

const segmentId = (
  scope: string,
  axis: CropMarkSegment['axis'],
  side: CropMarkSegment['side'],
  boundary: number,
  start: number,
  end: number,
) =>
  [scope, axis, side, coordinateKey(boundary), coordinateKey(start), coordinateKey(end)].join('-');

const makeSegment = (
  scope: string,
  axis: CropMarkSegment['axis'],
  side: CropMarkSegment['side'],
  boundaryMm: number,
  start: number,
  end: number,
  spec: CropMarkSpec,
): CropMarkSegment => ({
  id: segmentId(scope, axis, side, boundaryMm, start, end),
  axis,
  boundaryMm,
  side,
  startMm: axis === 'vertical' ? { x: boundaryMm, y: start } : { x: start, y: boundaryMm },
  endMm: axis === 'vertical' ? { x: boundaryMm, y: end } : { x: end, y: boundaryMm },
  strokeMm: spec.strokeMm,
  colorMode: spec.colorMode,
});

const maximumBleed = (items: readonly CropMarkItem[], side: keyof CropMarkItem['bleedInsetsMm']) =>
  Math.max(0, ...items.map((item) => item.bleedInsetsMm[side]));

const cropMarkSpaceDiagnostic = (
  invalidCount: number,
  spec: CropMarkSpec,
  boundary: CropMarkBoundaryKind,
): LayoutDiagnostic => ({
  severity: 'error',
  code: 'CROP_MARK_SPACE_INSUFFICIENT',
  message: `当前 ${boundary === 'printable' ? 'Printable Box' : 'Imposition Box'} 无法容纳 ${invalidCount} 条完整外置裁切标记。可增加整版余量、缩短标记或减小偏移。`,
  data: {
    invalidCount,
    requestedLengthMm: spec.lengthMm,
    requestedOffsetMm: spec.offsetMm,
    collisionPolicy: spec.collisionPolicy,
    suggestedStrategies: ['shorten', 'increase-imposition-inset'],
  },
});

const shortenToPrintableBox = (
  segment: CropMarkSegment,
  printableBoxMm: RectMm,
): CropMarkSegment | undefined => {
  const halfStroke = segment.strokeMm / 2;
  const next: CropMarkSegment = {
    ...segment,
    startMm: { ...segment.startMm },
    endMm: { ...segment.endMm },
  };
  if (segment.side === 'top') {
    next.startMm.y = Math.max(segment.startMm.y, printableBoxMm.y + halfStroke);
    if (next.startMm.y >= next.endMm.y - KEY_EPSILON_MM) return undefined;
  } else if (segment.side === 'bottom') {
    next.endMm.y = Math.min(segment.endMm.y, printableBoxMm.y + printableBoxMm.height - halfStroke);
    if (next.endMm.y <= next.startMm.y + KEY_EPSILON_MM) return undefined;
  } else if (segment.side === 'left') {
    next.startMm.x = Math.max(segment.startMm.x, printableBoxMm.x + halfStroke);
    if (next.startMm.x >= next.endMm.x - KEY_EPSILON_MM) return undefined;
  } else {
    next.endMm.x = Math.min(segment.endMm.x, printableBoxMm.x + printableBoxMm.width - halfStroke);
    if (next.endMm.x <= next.startMm.x + KEY_EPSILON_MM) return undefined;
  }
  return next;
};

export const cropMarkSegmentKey = (segment: CropMarkSegment) =>
  [
    segment.axis,
    coordinateKey(segment.startMm.x),
    coordinateKey(segment.startMm.y),
    coordinateKey(segment.endMm.x),
    coordinateKey(segment.endMm.y),
  ].join(':');

const deduplicateSegments = (segments: readonly CropMarkSegment[]) => {
  const unique = new Map<string, CropMarkSegment>();
  segments.forEach((segment) => {
    const key = cropMarkSegmentKey(segment);
    if (!unique.has(key)) unique.set(key, segment);
  });
  return [...unique.values()];
};

const itemXCoordinates = (item: CropMarkItem, style: CropMarkSpec['style']) => {
  const trim = item.trimBoxMm;
  const values = [trim.x, trim.x + trim.width];
  if (style === 'double') {
    values.push(trim.x - item.bleedInsetsMm.left, trim.x + trim.width + item.bleedInsetsMm.right);
  }
  return uniqueCoordinates(values);
};

const itemYCoordinates = (item: CropMarkItem, style: CropMarkSpec['style']) => {
  const trim = item.trimBoxMm;
  const values = [trim.y, trim.y + trim.height];
  if (style === 'double') {
    values.push(trim.y - item.bleedInsetsMm.top, trim.y + trim.height + item.bleedInsetsMm.bottom);
  }
  return uniqueCoordinates(values);
};

const sharedCandidates = (items: readonly CropMarkItem[], spec: CropMarkSpec) => {
  const bounds = itemBounds(items);
  const xCoordinates = uniqueCoordinates(
    items.flatMap((item) => itemXCoordinates(item, spec.style)),
  );
  const yCoordinates = uniqueCoordinates(
    items.flatMap((item) => itemYCoordinates(item, spec.style)),
  );
  const topGap = maximumBleed(items, 'top') + spec.offsetMm + spec.clearanceMm;
  const rightGap = maximumBleed(items, 'right') + spec.offsetMm + spec.clearanceMm;
  const bottomGap = maximumBleed(items, 'bottom') + spec.offsetMm + spec.clearanceMm;
  const leftGap = maximumBleed(items, 'left') + spec.offsetMm + spec.clearanceMm;
  const segments: CropMarkSegment[] = [];

  xCoordinates.forEach((x) => {
    segments.push(
      makeSegment(
        'shared',
        'vertical',
        'top',
        x,
        bounds.y - topGap - spec.lengthMm,
        bounds.y - topGap,
        spec,
      ),
      makeSegment(
        'shared',
        'vertical',
        'bottom',
        x,
        bounds.y + bounds.height + bottomGap,
        bounds.y + bounds.height + bottomGap + spec.lengthMm,
        spec,
      ),
    );
  });
  yCoordinates.forEach((y) => {
    segments.push(
      makeSegment(
        'shared',
        'horizontal',
        'left',
        y,
        bounds.x - leftGap - spec.lengthMm,
        bounds.x - leftGap,
        spec,
      ),
      makeSegment(
        'shared',
        'horizontal',
        'right',
        y,
        bounds.x + bounds.width + rightGap,
        bounds.x + bounds.width + rightGap + spec.lengthMm,
        spec,
      ),
    );
  });
  return deduplicateSegments(segments);
};

const perItemCandidates = (items: readonly CropMarkItem[], spec: CropMarkSpec) => {
  const segments = items.flatMap((item) => {
    const trim = item.trimBoxMm;
    const topGap = item.bleedInsetsMm.top + spec.offsetMm + spec.clearanceMm;
    const rightGap = item.bleedInsetsMm.right + spec.offsetMm + spec.clearanceMm;
    const bottomGap = item.bleedInsetsMm.bottom + spec.offsetMm + spec.clearanceMm;
    const leftGap = item.bleedInsetsMm.left + spec.offsetMm + spec.clearanceMm;
    const itemSegments: CropMarkSegment[] = [];
    itemXCoordinates(item, spec.style).forEach((x) => {
      itemSegments.push(
        makeSegment(
          item.id,
          'vertical',
          'top',
          x,
          trim.y - topGap - spec.lengthMm,
          trim.y - topGap,
          spec,
        ),
        makeSegment(
          item.id,
          'vertical',
          'bottom',
          x,
          trim.y + trim.height + bottomGap,
          trim.y + trim.height + bottomGap + spec.lengthMm,
          spec,
        ),
      );
    });
    itemYCoordinates(item, spec.style).forEach((y) => {
      itemSegments.push(
        makeSegment(
          item.id,
          'horizontal',
          'left',
          y,
          trim.x - leftGap - spec.lengthMm,
          trim.x - leftGap,
          spec,
        ),
        makeSegment(
          item.id,
          'horizontal',
          'right',
          y,
          trim.x + trim.width + rightGap,
          trim.x + trim.width + rightGap + spec.lengthMm,
          spec,
        ),
      );
    });
    return itemSegments;
  });
  return deduplicateSegments(segments);
};

const doubleLineDiagnostics = (
  items: readonly CropMarkItem[],
  spec: CropMarkSpec,
): LayoutDiagnostic[] => {
  if (spec.style !== 'double') return [];
  const relatedItemIds = items
    .filter((item) => Object.values(item.bleedInsetsMm).some((value) => value <= KEY_EPSILON_MM))
    .map((item) => item.id);
  if (relatedItemIds.length === 0) return [];
  return [
    {
      severity: 'warning',
      code: 'CROP_MARK_DOUBLE_LINES_COINCIDE',
      message: `${relatedItemIds.length} 个成品至少一侧未设置出血，对应的 Bleed 双线与 Trim 线重合。`,
      relatedItemIds,
    },
  ];
};

const resolveCandidates = (
  segments: readonly CropMarkSegment[],
  printableBoxMm: RectMm,
  items: readonly CropMarkItem[],
  spec: CropMarkSpec,
  baseDiagnostics: readonly LayoutDiagnostic[],
  boundary: CropMarkBoundaryKind,
): CropMarkResult => {
  const feasibility = evaluateCropMarkFeasibility(segments, printableBoxMm, items, boundary);
  if (feasibility.processingFit) {
    return { processingFit: true, segments: [...segments], diagnostics: [...baseDiagnostics] };
  }
  const invalidIds = new Set(feasibility.invalidSegmentIds);
  if (spec.collisionPolicy === 'shorten') {
    const shortened = segments.flatMap((segment) => {
      if (!invalidIds.has(segment.id)) return [segment];
      const replacement = shortenToPrintableBox(segment, printableBoxMm);
      return replacement === undefined ? [] : [replacement];
    });
    const shortenedFeasibility = evaluateCropMarkFeasibility(
      shortened,
      printableBoxMm,
      items,
      boundary,
    );
    if (shortenedFeasibility.processingFit && shortened.length === segments.length) {
      return {
        processingFit: true,
        segments: shortened,
        diagnostics: [
          ...baseDiagnostics,
          {
            severity: 'warning',
            code: 'CROP_MARKS_SHORTENED',
            message: `已按用户策略缩短 ${feasibility.invalidSegmentIds.length} 条外置裁切标记。`,
            data: { segmentIds: feasibility.invalidSegmentIds },
          },
        ],
      };
    }
  }
  const validSegments = segments.filter((segment) => !invalidIds.has(segment.id));
  const diagnostics: LayoutDiagnostic[] = [
    ...baseDiagnostics,
    ...feasibility.diagnostics,
    cropMarkSpaceDiagnostic(feasibility.invalidSegmentIds.length, spec, boundary),
  ];
  if (spec.collisionPolicy === 'hide-conflicting') {
    diagnostics.push({
      severity: 'warning',
      code: 'CROP_MARKS_HIDDEN_BY_POLICY',
      message: `已按用户策略隐藏 ${feasibility.invalidSegmentIds.length} 条冲突标记；加工可行性仍需人工确认。`,
    });
  }
  return { processingFit: false, segments: validSegments, diagnostics };
};

/** Generate deterministic crop-mark geometry for the selected project strategy. */
export function generateCropMarks(
  items: readonly CropMarkItem[],
  printableBoxMm: RectMm,
  spec: CropMarkSpec,
  boundary: CropMarkBoundaryKind = 'printable',
): CropMarkResult {
  if (!spec.enabled || items.length === 0) {
    return { processingFit: true, segments: [], diagnostics: [] };
  }
  if (spec.colorMode !== 'neutral-black') {
    return {
      processingFit: false,
      segments: [],
      diagnostics: [
        {
          severity: 'error',
          code: 'CROP_MARK_COLOR_UNSUPPORTED',
          message: '当前浏览器 RGB 输出仅支持中性黑裁切标记；100K 与套版色需要未来的分色输出管线。',
        },
      ],
    };
  }

  const baseDiagnostics = doubleLineDiagnostics(items, spec);
  if (spec.strategy !== 'per-item') {
    return resolveCandidates(
      sharedCandidates(items, spec),
      printableBoxMm,
      items,
      spec,
      baseDiagnostics,
      boundary,
    );
  }

  const perItem = perItemCandidates(items, spec);
  const feasibility = evaluateCropMarkFeasibility(perItem, printableBoxMm, items, boundary);
  if (!feasibility.processingFit && spec.collisionPolicy === 'switch-to-shared') {
    const shared = resolveCandidates(
      sharedCandidates(items, spec),
      printableBoxMm,
      items,
      spec,
      baseDiagnostics,
      boundary,
    );
    return {
      ...shared,
      diagnostics: [
        {
          severity: 'warning',
          code: 'CROP_MARKS_SWITCHED_TO_SHARED',
          message: `逐项标记有 ${feasibility.invalidSegmentIds.length} 条发生冲突，已按用户策略切换为共享外围标记。`,
          data: { segmentIds: feasibility.invalidSegmentIds },
        },
        ...shared.diagnostics,
      ],
    };
  }
  return resolveCandidates(perItem, printableBoxMm, items, spec, baseDiagnostics, boundary);
}

/** Generate shared exterior coordinate marks regardless of the stored strategy. */
export function generateSharedCropMarks(
  items: readonly CropMarkItem[],
  printableBoxMm: RectMm,
  spec: CropMarkSpec,
  boundary: CropMarkBoundaryKind = 'printable',
): CropMarkResult {
  return generateCropMarks(items, printableBoxMm, { ...spec, strategy: 'shared-grid' }, boundary);
}
