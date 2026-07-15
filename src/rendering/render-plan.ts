import { generateSharedCropMarks } from '@/crop-marks';
import type { LayoutDiagnostic } from '@/domain/layout';
import type { AssetRecord, IccProfileResource, ProjectDocument } from '@/domain/project';
import { ProjectDocumentSchema } from '@/domain/project';
import { getPaperBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { resolveImagePlacement } from '@/geometry/image-placement';
import { mmToPx, rectMmToPixelBounds, type PixelBounds } from '@/geometry/units';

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
    format: 'jpeg' | 'tiff';
    bitsPerSample: 8 | 16;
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
  project.export.format === 'jpeg'
    ? { kind: 'builtin', profile: 'srgb' }
    : resourceProfile(project.export.outputProfileResourceId, profiles);

const snapStrokeCoordinate = (raw: number, strokePx: number) =>
  Math.round(raw) + (strokePx % 2 === 1 ? 0.5 : 0);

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
      const resolved = resolveImagePlacement(item.placement, asset, { targetPpi: ppi });
      const sourceRectPx = integerBounds(resolved.sourceRectPx);
      const destinationPx = outputLocalBounds(resolved.destinationRectMm, outputMm, ppi);
      const clipPx = outputLocalBounds(resolved.frameMm, outputMm, ppi);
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
  const cropResult = generateSharedCropMarks(
    project.items.map((item) => ({
      id: item.id,
      trimBoxMm: item.trimBoxMm,
      bleedInsetsMm: item.bleedInsetsMm,
    })),
    printable,
    project.cropMarks,
  );
  const cropMarks = cropResult.segments.map((segment): RenderCropMarkOperation => {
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

  const selectedOutputProfile = outputProfile(project, profiles);
  const pixelCount = outputPixels.width * outputPixels.height;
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
    },
    calibration: {
      offsetX: project.printProfile.calibration.offsetX,
      offsetY: project.printProfile.calibration.offsetY,
      scaleX: project.printProfile.calibration.scaleX ?? 1,
      scaleY: project.printProfile.calibration.scaleY ?? 1,
    },
    colorManagement: {
      workingSpaceId: project.colorManagement.workingSpaceId,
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
    processingFit: cropResult.processingFit,
    diagnostics: cropResult.diagnostics,
    memory: {
      rgba8Bytes: pixelCount * 4,
      rgb16Bytes: pixelCount * 3 * 2,
      floatRgbaEquivalentBytes: pixelCount * 4 * 4,
    },
  };
  return deepFreeze(plan);
}
