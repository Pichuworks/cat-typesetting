import { evaluateCropMarkFeasibility, generateCropMarks } from '@/crop-marks';
import { BUILTIN_SRGB_PROFILE_ID, WORKING_SPACE_XYZ_D50_FLOAT } from '@/domain/export';
import type { LayoutDiagnostic } from '@/domain/layout';
import type { AssetRecord, IccProfileResource, ProjectDocument } from '@/domain/project';
import type { PrintCalibration } from '@/domain/print-profile';
import { ProjectDocumentSchema } from '@/domain/project';
import {
  getImpositionBoxMm,
  getItemsOutsideImpositionIds,
  getPaperBoxMm,
  getPrintableBoxMm,
  getQualityBoxMm,
} from '@/geometry/boxes';
import { calculateEffectivePpi, classifyEffectivePpi } from '@/geometry/effective-ppi';
import { resolveProductImagePlacement } from '@/geometry/image-placement';
import { containsRect, outsetRect } from '@/geometry/rect';
import { mmToPx, rectMmToPixelBounds, type PixelBounds } from '@/geometry/units';
import { cropMarkPixelBounds, pixelBoundsIntersect } from './crop-mark-pixels';

/** A built-in or persisted ICC profile required by the renderer. */
export type RenderProfileReference =
  | Readonly<{ kind: 'builtin'; profile: 'srgb' | 'gray-gamma-2.2' }>
  | Readonly<{ kind: 'resource'; resourceId: string; blobKey: string }>;

/** Deterministic input-profile selection for one placed asset. */
export interface RenderInputProfile {
  readonly origin: 'embedded' | 'user-assigned' | 'assumed';
  readonly reference: RenderProfileReference;
}

/** One source-image operation in stable project item order. */
export interface RenderImageOperation {
  readonly id: string;
  readonly itemId: string;
  readonly assetId: string;
  readonly assetBlobKey: string;
  readonly sourceRectPx: Readonly<PixelBounds>;
  readonly destinationPx: Readonly<PixelBounds>;
  readonly clipPx: Readonly<PixelBounds>;
  readonly rotationDeg: 0 | 90 | 180 | 270;
  readonly opacity: number;
  readonly effectivePpi: Readonly<{ x: number; y: number }>;
  readonly bleedRequired: boolean;
  readonly bleedFilled: boolean;
  readonly inputProfile: RenderInputProfile;
}

/** One pixel-snapped crop-mark stroke with a butt line cap. */
export interface RenderCropMarkOperation {
  readonly id: string;
  readonly axis: 'horizontal' | 'vertical';
  readonly startPx: Readonly<{ x: number; y: number }>;
  readonly endPx: Readonly<{ x: number; y: number }>;
  readonly strokePx: number;
  readonly lineCap: 'butt';
  readonly colorMode: 'neutral-black' | '100k' | 'registration';
}

/** Conservative full-frame equivalents shown before allocating export memory. */
export interface RenderMemoryEstimate {
  readonly rgba8Bytes: number;
  readonly rgb16Bytes: number;
  readonly floatRgbaEquivalentBytes: number;
  readonly estimatedPeakBytes: number;
  readonly risk: 'normal' | 'warning' | 'blocked';
}

/** Preflight facts displayed before the renderer allocates browser memory. */
export interface RenderPreflight {
  readonly lowPpiImageIds: readonly string[];
  readonly qualityWarningItemIds: readonly string[];
  readonly outsideImpositionItemIds: readonly string[];
  readonly outsidePrintableItemIds: readonly string[];
  readonly unfilledBleedItemIds: readonly string[];
}

/** Immutable renderer input shared by every raster format adapter. */
export interface RenderPlan {
  readonly version: 1;
  readonly projectId: string;
  readonly output: Readonly<{
    range: 'printable-box' | 'paper-box';
    ppi: number;
    paperOriginMm: Readonly<{ x: number; y: number }>;
    widthMm: number;
    heightMm: number;
    widthPx: number;
    heightPx: number;
    format: 'jpeg' | 'png' | 'pdf' | 'tiff';
    bitsPerSample: 8 | 16;
    encoder:
      | Readonly<{ format: 'jpeg'; quality: number }>
      | Readonly<{ format: 'png'; compression: 'deflate' }>
      | Readonly<{ format: 'pdf'; rasterFormat: 'png' }>
      | Readonly<{ format: 'tiff'; compression: 'deflate' }>;
  }>;
  readonly calibration: Readonly<{
    offsetX: number;
    offsetY: number;
    scaleX: number;
    scaleY: number;
  }>;
  readonly colorManagement: Readonly<{
    workingSpaceId: string;
    renderingIntent:
      'perceptual' | 'relative-colorimetric' | 'absolute-colorimetric' | 'saturation';
    blackPointCompensation: boolean;
    outputProfile: RenderProfileReference;
  }>;
  readonly images: readonly RenderImageOperation[];
  readonly cropMarks: readonly RenderCropMarkOperation[];
  readonly requiredAssetIds: readonly string[];
  readonly requiredProfileIds: readonly string[];
  readonly processingFit: boolean;
  readonly diagnostics: readonly LayoutDiagnostic[];
  readonly preflight: RenderPreflight;
  readonly memory: RenderMemoryEstimate;
}

/** Structured failure raised when a project cannot produce an honest render plan. */
export class RenderPlanBuildError extends Error {
  readonly diagnostics: readonly LayoutDiagnostic[];

  constructor(diagnostics: readonly LayoutDiagnostic[]) {
    super(diagnostics.map((diagnostic) => diagnostic.message).join('\n'));
    this.name = 'RenderPlanBuildError';
    this.diagnostics = diagnostics;
  }
}

const fail = (code: string, message: string, relatedItemIds?: string[]): never => {
  throw new RenderPlanBuildError([
    {
      severity: 'error',
      code,
      message,
      ...(relatedItemIds !== undefined && { relatedItemIds }),
    },
  ]);
};

const integerBounds = (rect: { x: number; y: number; width: number; height: number }) => {
  const left = Math.round(rect.x);
  const top = Math.round(rect.y);
  const right = Math.round(rect.x + rect.width);
  const bottom = Math.round(rect.y + rect.height);
  return { left, top, right, bottom, width: right - left, height: bottom - top };
};

const outputLocalBounds = (
  rect: { x: number; y: number; width: number; height: number },
  origin: { x: number; y: number },
  ppi: number,
) => rectMmToPixelBounds({ ...rect, x: rect.x - origin.x, y: rect.y - origin.y }, ppi);

const calibratedRect = (
  rect: { x: number; y: number; width: number; height: number },
  origin: { x: number; y: number },
  calibration: PrintCalibration,
) => {
  const scaleX = calibration.scaleX ?? 1;
  const scaleY = calibration.scaleY ?? 1;
  return {
    x: origin.x + (rect.x - origin.x) * scaleX + calibration.offsetX,
    y: origin.y + (rect.y - origin.y) * scaleY + calibration.offsetY,
    width: rect.width * scaleX,
    height: rect.height * scaleY,
  };
};

const calibratedPoint = (
  point: { x: number; y: number },
  origin: { x: number; y: number },
  calibration: PrintCalibration,
) => {
  const scaleX = calibration.scaleX ?? 1;
  const scaleY = calibration.scaleY ?? 1;
  return {
    x: origin.x + (point.x - origin.x) * scaleX + calibration.offsetX,
    y: origin.y + (point.y - origin.y) * scaleY + calibration.offsetY,
  };
};

const resourceProfile = (
  profileId: string,
  profiles: ReadonlyMap<string, IccProfileResource>,
): RenderProfileReference => {
  const profile = profiles.get(profileId);
  if (profile === undefined || profile.relinkState === 'missing') {
    return fail('RENDER_PROFILE_MISSING', `渲染所需 ICC 配置“${profileId}”不可用。`);
  }
  return { kind: 'resource', resourceId: profile.id, blobKey: profile.blobKey };
};

const inputProfile = (
  asset: AssetRecord,
  project: ProjectDocument,
  profiles: ReadonlyMap<string, IccProfileResource>,
): RenderInputProfile => {
  if (asset.iccProfileResourceId !== undefined) {
    return {
      origin: 'embedded',
      reference: resourceProfile(asset.iccProfileResourceId, profiles),
    };
  }
  const assigned = project.colorManagement.inputProfileAssignments[asset.id];
  if (assigned !== undefined) {
    return { origin: 'user-assigned', reference: resourceProfile(assigned, profiles) };
  }
  if (asset.colorModel === 'cmyk') {
    return fail(
      'RENDER_CMYK_PROFILE_REQUIRED',
      `未标记的 CMYK 资源“${asset.name}”必须指定输入 ICC 配置。`,
    );
  }
  return {
    origin: 'assumed',
    reference: {
      kind: 'builtin',
      profile: asset.colorModel === 'gray' ? 'gray-gamma-2.2' : 'srgb',
    },
  };
};

const outputProfile = (
  project: ProjectDocument,
  profiles: ReadonlyMap<string, IccProfileResource>,
): RenderProfileReference =>
  project.export.format === 'jpeg' ||
  project.export.format === 'pdf' ||
  project.export.outputProfileResourceId === BUILTIN_SRGB_PROFILE_ID
    ? { kind: 'builtin', profile: 'srgb' }
    : resourceProfile(project.export.outputProfileResourceId, profiles);

const snapStrokeCoordinate = (raw: number, strokePx: number) =>
  Math.round(raw) + (strokePx % 2 === 1 ? 0.5 : 0);

const MEMORY_WARNING_BYTES = 1024 ** 3;
const MEMORY_BLOCK_BYTES = 2 * 1024 ** 3;

const collectResourceProfileIds = (
  images: readonly RenderImageOperation[],
  output: RenderProfileReference,
) => {
  const ids: string[] = [];
  const append = (reference: RenderProfileReference) => {
    if (reference.kind === 'resource' && !ids.includes(reference.resourceId)) {
      ids.push(reference.resourceId);
    }
  };
  images.forEach((image) => append(image.inputProfile.reference));
  append(output);
  return ids;
};

const deepFreeze = <T>(value: T): Readonly<T> => {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value;
  Object.values(value as Record<string, unknown>).forEach((entry) => deepFreeze(entry));
  return Object.freeze(value);
};

/** Build a validated, pixel-deterministic plan without reading resource bytes. */
export function buildRenderPlan(input: ProjectDocument): RenderPlan {
  const project = ProjectDocumentSchema.parse(input);
  const ppi = project.export.ppi;
  const outputMm =
    project.export.range === 'paper-box'
      ? getPaperBoxMm(project.printProfile)
      : getPrintableBoxMm(project.printProfile);
  const outputPixels = outputLocalBounds(outputMm, outputMm, ppi);
  if (outputPixels.width <= 0 || outputPixels.height <= 0) {
    return fail('RENDER_OUTPUT_EMPTY', '当前物理范围与 PPI 组合无法产生有效像素画布。');
  }

  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const profiles = new Map(project.profiles.map((profile) => [profile.id, profile]));
  const images = project.items.flatMap((item): RenderImageOperation[] => {
    if (item.placement === undefined) return [];
    const asset = assets.get(item.placement.assetId);
    if (asset === undefined || asset.relinkState === 'missing') {
      return fail('RENDER_ASSET_MISSING', `成品“${item.name}”引用的原始图片不可用。`, [item.id]);
    }
    try {
      const resolved = resolveProductImagePlacement(item, asset, { targetPpi: ppi });
      const sourceRectPx = integerBounds(resolved.sourceRectPx);
      const calibratedDestination = calibratedRect(
        resolved.destinationRectMm,
        outputMm,
        project.printProfile.calibration,
      );
      const calibratedClip = calibratedRect(
        resolved.clipRectMm,
        outputMm,
        project.printProfile.calibration,
      );
      const calibratedBleed = calibratedRect(
        outsetRect(item.trimBoxMm, item.bleedInsetsMm),
        outputMm,
        project.printProfile.calibration,
      );
      const destinationPx = outputLocalBounds(calibratedDestination, outputMm, ppi);
      const clipPx = outputLocalBounds(calibratedClip, outputMm, ppi);
      if (
        sourceRectPx.width <= 0 ||
        sourceRectPx.height <= 0 ||
        destinationPx.width <= 0 ||
        destinationPx.height <= 0 ||
        clipPx.width <= 0 ||
        clipPx.height <= 0
      ) {
        return fail(
          'RENDER_PLACEMENT_EMPTY',
          `成品“${item.name}”的图片变换在目标 PPI 下没有有效像素区域。`,
          [item.id],
        );
      }
      return [
        {
          id: `image:${item.id}`,
          itemId: item.id,
          assetId: asset.id,
          assetBlobKey: asset.blobKey,
          sourceRectPx,
          destinationPx,
          clipPx,
          rotationDeg: resolved.rotationDeg,
          opacity: resolved.opacity,
          effectivePpi: calculateEffectivePpi({
            usedWidthPx: resolved.usedSourceWidthPx,
            usedHeightPx: resolved.usedSourceHeightPx,
            placedWidthMm: calibratedDestination.width,
            placedHeightMm: calibratedDestination.height,
          }),
          bleedRequired: Object.values(item.bleedInsetsMm).some((value) => value > 0),
          bleedFilled:
            containsRect(calibratedDestination, calibratedBleed) &&
            containsRect(calibratedClip, calibratedBleed),
          inputProfile: inputProfile(asset, project, profiles),
        },
      ];
    } catch (error) {
      if (error instanceof RenderPlanBuildError) throw error;
      return fail(
        'RENDER_PLACEMENT_INVALID',
        `成品“${item.name}”的图片变换无效：${error instanceof Error ? error.message : String(error)}`,
        [item.id],
      );
    }
  });

  const printable = getPrintableBoxMm(project.printProfile);
  const quality = getQualityBoxMm(project.printProfile);
  const imposition = getImpositionBoxMm(project);
  const outsideImpositionItemIds = getItemsOutsideImpositionIds(project);
  const outsidePrintableItemIds = project.items
    .filter((item) => {
      const calibratedBleed = calibratedRect(
        outsetRect(item.trimBoxMm, item.bleedInsetsMm),
        outputMm,
        project.printProfile.calibration,
      );
      return !containsRect(printable, calibratedBleed);
    })
    .map((item) => item.id);
  const qualityWarningItemIds =
    quality === undefined
      ? []
      : project.items
          .filter((item) => {
            const calibratedBleed = calibratedRect(
              outsetRect(item.trimBoxMm, item.bleedInsetsMm),
              outputMm,
              project.printProfile.calibration,
            );
            return !containsRect(quality, calibratedBleed);
          })
          .map((item) => item.id);
  const cropResult = generateCropMarks(
    project.items.map((item) => ({
      id: item.id,
      trimBoxMm: item.trimBoxMm,
      bleedInsetsMm: item.bleedInsetsMm,
    })),
    imposition,
    project.cropMarks,
    'imposition',
  );
  const calibratedCropSegments = cropResult.segments.map((segment) => ({
    ...segment,
    startMm: calibratedPoint(segment.startMm, outputMm, project.printProfile.calibration),
    endMm: calibratedPoint(segment.endMm, outputMm, project.printProfile.calibration),
  }));
  const calibratedCropItems = project.items.map((item) => ({
    id: item.id,
    trimBoxMm: calibratedRect(item.trimBoxMm, outputMm, project.printProfile.calibration),
    bleedInsetsMm: item.bleedInsetsMm,
  }));
  const calibratedCropFeasibility = evaluateCropMarkFeasibility(
    calibratedCropSegments,
    printable,
    calibratedCropItems,
  );
  const invalidCalibratedCropMarkIds = new Set(calibratedCropFeasibility.invalidSegmentIds);
  const snappedCropMarks = calibratedCropSegments
    .filter((segment) => !invalidCalibratedCropMarkIds.has(segment.id))
    .map((segment): RenderCropMarkOperation => {
      const strokePx = Math.max(1, Math.round(mmToPx(segment.strokeMm, ppi)));
      const startRaw = {
        x: mmToPx(segment.startMm.x - outputMm.x, ppi),
        y: mmToPx(segment.startMm.y - outputMm.y, ppi),
      };
      const endRaw = {
        x: mmToPx(segment.endMm.x - outputMm.x, ppi),
        y: mmToPx(segment.endMm.y - outputMm.y, ppi),
      };
      return {
        id: segment.id,
        axis: segment.axis,
        startPx:
          segment.axis === 'horizontal'
            ? { x: Math.round(startRaw.x), y: snapStrokeCoordinate(startRaw.y, strokePx) }
            : { x: snapStrokeCoordinate(startRaw.x, strokePx), y: Math.round(startRaw.y) },
        endPx:
          segment.axis === 'horizontal'
            ? { x: Math.round(endRaw.x), y: snapStrokeCoordinate(endRaw.y, strokePx) }
            : { x: snapStrokeCoordinate(endRaw.x, strokePx), y: Math.round(endRaw.y) },
        strokePx,
        lineCap: 'butt',
        colorMode: segment.colorMode,
      };
    });
  const calibratedTrimPixelBounds = calibratedCropItems.map((item) => ({
    itemId: item.id,
    bounds: outputLocalBounds(item.trimBoxMm, outputMm, ppi),
  }));
  const pixelOutsideCropMarks = snappedCropMarks.filter((mark) => {
    const bounds = cropMarkPixelBounds(mark);
    return (
      bounds.left < 0 ||
      bounds.top < 0 ||
      bounds.right > outputPixels.width ||
      bounds.bottom > outputPixels.height
    );
  });
  const pixelCrossingCropMarks = snappedCropMarks.filter((mark) => {
    const bounds = cropMarkPixelBounds(mark);
    return calibratedTrimPixelBounds.some((trim) => pixelBoundsIntersect(bounds, trim.bounds));
  });
  const invalidPixelCropMarkIds = new Set(
    [...pixelOutsideCropMarks, ...pixelCrossingCropMarks].map((mark) => mark.id),
  );
  const cropMarks = snappedCropMarks.filter((mark) => !invalidPixelCropMarkIds.has(mark.id));

  const selectedOutputProfile = outputProfile(project, profiles);
  const migratedWorkingSpace = project.colorManagement.workingSpaceId === 'linear-rec2020';
  const workingSpaceId = migratedWorkingSpace
    ? WORKING_SPACE_XYZ_D50_FLOAT
    : project.colorManagement.workingSpaceId;
  if (workingSpaceId !== WORKING_SPACE_XYZ_D50_FLOAT) {
    return fail('RENDER_WORKING_SPACE_UNSUPPORTED', `不支持的高精度工作空间“${workingSpaceId}”。`);
  }
  const diagnostics: LayoutDiagnostic[] = [
    ...cropResult.diagnostics,
    ...calibratedCropFeasibility.diagnostics,
    ...(pixelOutsideCropMarks.length > 0
      ? [
          {
            severity: 'error' as const,
            code: 'RENDER_CROP_MARK_OUTSIDE_PIXEL_CANVAS',
            message: `${pixelOutsideCropMarks.length} 条裁切标记在像素吸附后超出导出画布，已从输出层移除。`,
            data: { segmentIds: pixelOutsideCropMarks.map((mark) => mark.id) },
          },
        ]
      : []),
    ...(pixelCrossingCropMarks.length > 0
      ? [
          {
            severity: 'error' as const,
            code: 'RENDER_CROP_MARK_CROSSES_TRIM_PIXELS',
            message: `${pixelCrossingCropMarks.length} 条裁切标记在像素吸附后进入 Trim Box，已从输出层移除。`,
            data: { segmentIds: pixelCrossingCropMarks.map((mark) => mark.id) },
          },
        ]
      : []),
    ...(outsideImpositionItemIds.length > 0
      ? [
          {
            severity: 'error' as const,
            code: 'RENDER_CONTENT_OUTSIDE_IMPOSITION',
            message: `${outsideImpositionItemIds.length} 个成品的 Bleed Box 超出 Imposition Box。`,
            relatedItemIds: outsideImpositionItemIds,
          },
        ]
      : []),
    ...(outsidePrintableItemIds.length > 0
      ? [
          {
            severity: 'error' as const,
            code: 'RENDER_CONTENT_OUTSIDE_PRINTABLE',
            message: `${outsidePrintableItemIds.length} 个成品的校准后出血范围超出 Printable Box。`,
            relatedItemIds: outsidePrintableItemIds,
          },
        ]
      : []),
    ...(qualityWarningItemIds.length > 0
      ? [
          {
            severity: 'warning' as const,
            code: 'RENDER_CONTENT_IN_QUALITY_WARNING_AREA',
            message: `${qualityWarningItemIds.length} 个成品的校准后 Bleed Box 进入打印质量警告区域。`,
            relatedItemIds: qualityWarningItemIds,
          },
        ]
      : []),
    ...(migratedWorkingSpace
      ? [
          {
            severity: 'warning' as const,
            code: 'RENDER_WORKING_SPACE_MIGRATED',
            message: '旧的 linear-rec2020 占位标识已迁移为真实的 float XYZ D50 工作空间。',
          },
        ]
      : []),
  ];
  const pixelCount = outputPixels.width * outputPixels.height;
  const rgba8Bytes = pixelCount * 4;
  const rgb16Bytes = pixelCount * 3 * 2;
  const floatRgbaEquivalentBytes = pixelCount * 4 * 4;
  const estimatedPeakBytes =
    floatRgbaEquivalentBytes +
    (project.export.bitsPerSample === 8 ? rgba8Bytes : rgb16Bytes) +
    (project.export.format === 'pdf' ? rgba8Bytes : 0) +
    128 * 1024 * 1024;
  const memoryRisk =
    estimatedPeakBytes >= MEMORY_BLOCK_BYTES
      ? 'blocked'
      : estimatedPeakBytes >= MEMORY_WARNING_BYTES
        ? 'warning'
        : 'normal';
  const lowPpiImageIds = images
    .filter((image) => {
      const quality = classifyEffectivePpi(image.effectivePpi, project.ppiThresholds);
      return quality === 'low' || quality === 'warning';
    })
    .map((image) => image.id);
  const unfilledBleedItemIds = images
    .filter((image) => image.bleedRequired && !image.bleedFilled)
    .map((image) => image.itemId);
  if (unfilledBleedItemIds.length > 0) {
    diagnostics.push({
      severity: 'error',
      code: 'RENDER_IMAGE_BLEED_UNFILLED',
      message: `${unfilledBleedItemIds.length} 个成品的图片未覆盖完整 Bleed Box。请使用“填满出血”或调整图片缩放。`,
      relatedItemIds: unfilledBleedItemIds,
    });
  }
  const plan: RenderPlan = {
    version: 1,
    projectId: project.id,
    output: {
      range: project.export.range,
      ppi,
      paperOriginMm: { x: outputMm.x, y: outputMm.y },
      widthMm: outputMm.width,
      heightMm: outputMm.height,
      widthPx: outputPixels.width,
      heightPx: outputPixels.height,
      format: project.export.format,
      bitsPerSample: project.export.bitsPerSample,
      encoder:
        project.export.format === 'jpeg'
          ? { format: 'jpeg', quality: project.export.quality }
          : project.export.format === 'pdf'
            ? { format: 'pdf', rasterFormat: project.export.rasterFormat }
            : project.export.format === 'png'
              ? { format: 'png', compression: project.export.compression }
              : { format: 'tiff', compression: project.export.compression },
    },
    calibration: {
      offsetX: project.printProfile.calibration.offsetX,
      offsetY: project.printProfile.calibration.offsetY,
      scaleX: project.printProfile.calibration.scaleX ?? 1,
      scaleY: project.printProfile.calibration.scaleY ?? 1,
    },
    colorManagement: {
      workingSpaceId,
      renderingIntent: project.colorManagement.renderingIntent,
      blackPointCompensation: project.colorManagement.blackPointCompensation,
      outputProfile: selectedOutputProfile,
    },
    images,
    cropMarks,
    requiredAssetIds: images
      .map((image) => image.assetId)
      .filter((assetId, index, all) => all.indexOf(assetId) === index),
    requiredProfileIds: collectResourceProfileIds(images, selectedOutputProfile),
    processingFit:
      cropResult.processingFit &&
      calibratedCropFeasibility.processingFit &&
      invalidPixelCropMarkIds.size === 0 &&
      outsideImpositionItemIds.length === 0 &&
      outsidePrintableItemIds.length === 0 &&
      unfilledBleedItemIds.length === 0,
    diagnostics,
    preflight: {
      lowPpiImageIds,
      qualityWarningItemIds,
      outsideImpositionItemIds,
      outsidePrintableItemIds,
      unfilledBleedItemIds,
    },
    memory: {
      rgba8Bytes,
      rgb16Bytes,
      floatRgbaEquivalentBytes,
      estimatedPeakBytes,
      risk: memoryRisk,
    },
  };
  return deepFreeze(plan);
}
