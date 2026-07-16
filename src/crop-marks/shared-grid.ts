import type { RectMm } from '@/domain/common';
import type { CropMarkSpec, LayoutDiagnostic } from '@/domain/layout';
import { evaluateCropMarkFeasibility } from './feasibility';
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
  axis: CropMarkSegment['axis'],
  side: CropMarkSegment['side'],
  boundary: number,
) => `${axis}-${side}-${coordinateKey(boundary)}`;

const makeSegment = (
  axis: CropMarkSegment['axis'],
  side: CropMarkSegment['side'],
  boundaryMm: number,
  start: number,
  end: number,
  spec: CropMarkSpec,
): CropMarkSegment => ({
  id: segmentId(axis, side, boundaryMm),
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

const cropMarkSpaceDiagnostic = (invalidCount: number, spec: CropMarkSpec): LayoutDiagnostic => ({
  severity: 'error',
  code: 'CROP_MARK_SPACE_INSUFFICIENT',
  message: `当前 Printable Box 无法容纳 ${invalidCount} 条完整外置裁切标记。可增加整版余量、缩短标记或减小偏移。`,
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

/** Generate only exterior coordinate ticks for unique grid Trim boundaries. */
export function generateSharedCropMarks(
  items: readonly CropMarkItem[],
  printableBoxMm: RectMm,
  spec: CropMarkSpec,
): CropMarkResult {
  if (!spec.enabled || items.length === 0) {
    return { processingFit: true, segments: [], diagnostics: [] };
  }
  const unsupported: LayoutDiagnostic[] = [];
  if (spec.strategy === 'per-item') {
    unsupported.push({
      severity: 'error',
      code: 'CROP_MARK_STRATEGY_UNSUPPORTED',
      message: '当前渲染器尚未实现逐项裁切标记；请选择自动或共享网格策略。',
    });
  }
  if (spec.style === 'double') {
    unsupported.push({
      severity: 'error',
      code: 'CROP_MARK_STYLE_UNSUPPORTED',
      message: '当前渲染器尚未实现双线裁切标记；请选择单线。',
    });
  }
  if (spec.colorMode !== 'neutral-black') {
    unsupported.push({
      severity: 'error',
      code: 'CROP_MARK_COLOR_UNSUPPORTED',
      message: '当前浏览器 RGB 输出仅支持中性黑裁切标记；100K 与套版色需要未来的分色输出管线。',
    });
  }
  if (unsupported.length > 0) {
    return { processingFit: false, segments: [], diagnostics: unsupported };
  }
  const bounds = itemBounds(items);
  const xCoordinates = uniqueCoordinates(
    items.flatMap((item) => [item.trimBoxMm.x, item.trimBoxMm.x + item.trimBoxMm.width]),
  );
  const yCoordinates = uniqueCoordinates(
    items.flatMap((item) => [item.trimBoxMm.y, item.trimBoxMm.y + item.trimBoxMm.height]),
  );
  const topGap = maximumBleed(items, 'top') + spec.offsetMm + spec.clearanceMm;
  const rightGap = maximumBleed(items, 'right') + spec.offsetMm + spec.clearanceMm;
  const bottomGap = maximumBleed(items, 'bottom') + spec.offsetMm + spec.clearanceMm;
  const leftGap = maximumBleed(items, 'left') + spec.offsetMm + spec.clearanceMm;
  const segments: CropMarkSegment[] = [];

  xCoordinates.forEach((x) => {
    segments.push(
      makeSegment('vertical', 'top', x, bounds.y - topGap - spec.lengthMm, bounds.y - topGap, spec),
      makeSegment(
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
        'horizontal',
        'left',
        y,
        bounds.x - leftGap - spec.lengthMm,
        bounds.x - leftGap,
        spec,
      ),
      makeSegment(
        'horizontal',
        'right',
        y,
        bounds.x + bounds.width + rightGap,
        bounds.x + bounds.width + rightGap + spec.lengthMm,
        spec,
      ),
    );
  });

  const feasibility = evaluateCropMarkFeasibility(segments, printableBoxMm, items);
  if (feasibility.processingFit) {
    return { processingFit: true, segments, diagnostics: [] };
  }
  const invalidIds = new Set(feasibility.invalidSegmentIds);
  if (spec.collisionPolicy === 'shorten') {
    const shortened = segments.flatMap((segment) => {
      if (!invalidIds.has(segment.id)) return [segment];
      const replacement = shortenToPrintableBox(segment, printableBoxMm);
      return replacement === undefined ? [] : [replacement];
    });
    const shortenedFeasibility = evaluateCropMarkFeasibility(shortened, printableBoxMm, items);
    if (shortenedFeasibility.processingFit && shortened.length === segments.length) {
      return {
        processingFit: true,
        segments: shortened,
        diagnostics: [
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
  const diagnostics = [
    ...feasibility.diagnostics,
    cropMarkSpaceDiagnostic(feasibility.invalidSegmentIds.length, spec),
  ];
  if (spec.collisionPolicy === 'hide-conflicting') {
    diagnostics.push({
      severity: 'warning',
      code: 'CROP_MARKS_HIDDEN_BY_POLICY',
      message: `已按用户策略隐藏 ${feasibility.invalidSegmentIds.length} 条冲突标记；加工可行性仍需人工确认。`,
    });
  }
  return { processingFit: false, segments: validSegments, diagnostics };
}

export const cropMarkSegmentKey = (segment: CropMarkSegment) =>
  [
    segment.axis,
    coordinateKey(segment.startMm.x),
    coordinateKey(segment.startMm.y),
    coordinateKey(segment.endMm.x),
    coordinateKey(segment.endMm.y),
  ].join(':');
