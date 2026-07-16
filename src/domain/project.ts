import { z } from 'zod';
import {
  IdSchema,
  InsetsMmSchema,
  MmSchema,
  NameSchema,
  NonEmptyStringSchema,
  NormalizedUnitSchema,
  PersistedBlobKeySchema,
  RectMmSchema,
} from './common';
import { BUILTIN_SRGB_PROFILE_ID, ColorManagementSpecSchema, ExportSpecSchema } from './export';
import { CropMarkSpecSchema, LayoutRequestSchema } from './layout';
import { DEFAULT_PPI_THRESHOLDS, PpiThresholdsSchema } from './ppi';
import { getOrientedPaperDimensions, getPrintablePageInsets } from '@/geometry/feed-insets';
import { PrintConditionProfileSchema } from './print-profile';

const AssetRecordFields = {
  id: IdSchema,
  name: NameSchema,
  mimeType: NonEmptyStringSchema,
  widthPx: z.number().int().positive(),
  heightPx: z.number().int().positive(),
  exifOrientation: z.number().int().min(1).max(8).optional(),
  embeddedPpiX: z.number().finite().positive().optional(),
  embeddedPpiY: z.number().finite().positive().optional(),
  colorModel: z.enum(['rgb', 'gray', 'cmyk', 'other']).optional(),
  bitsPerSample: z.number().int().positive().optional(),
  hasEmbeddedIcc: z.boolean().optional(),
  iccProfileResourceId: IdSchema.optional(),
} as const;

export const AssetRecordSchema = z.discriminatedUnion('relinkState', [
  z
    .object({
      ...AssetRecordFields,
      relinkState: z.literal('linked'),
      blobKey: PersistedBlobKeySchema,
    })
    .strict(),
  z
    .object({
      ...AssetRecordFields,
      relinkState: z.literal('missing'),
      blobKey: PersistedBlobKeySchema.optional(),
    })
    .strict(),
]);

export type AssetRecord = z.infer<typeof AssetRecordSchema>;

export const NormalizedCropSchema = z
  .object({
    x: NormalizedUnitSchema,
    y: NormalizedUnitSchema,
    width: NormalizedUnitSchema.positive(),
    height: NormalizedUnitSchema.positive(),
  })
  .strict()
  .refine(({ x, width }) => x + width <= 1, {
    message: 'Crop must fit within the normalized source width',
    path: ['width'],
  })
  .refine(({ y, height }) => y + height <= 1, {
    message: 'Crop must fit within the normalized source height',
    path: ['height'],
  });

export type NormalizedCrop = z.infer<typeof NormalizedCropSchema>;

export const PlacementAlignmentSchema = z
  .object({
    horizontal: z.enum(['start', 'center', 'end']),
    vertical: z.enum(['start', 'center', 'end']),
  })
  .strict();

export type PlacementAlignment = z.infer<typeof PlacementAlignmentSchema>;

export const ImagePlacementSchema = z
  .object({
    assetId: IdSchema,
    frameMm: RectMmSchema,
    crop: NormalizedCropSchema,
    cropAspectRatioLocked: z.boolean().optional(),
    fitMode: z.enum(['contain', 'cover', 'stretch', 'pixel-100', 'physical-size']),
    bleedMode: z.enum(['fill', 'trim-only']).default('fill'),
    alignment: PlacementAlignmentSchema,
    zoom: z.number().finite().positive(),
    offsetX: MmSchema,
    offsetY: MmSchema,
    rotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    opacity: NormalizedUnitSchema,
  })
  .strict();

export type ImagePlacement = z.infer<typeof ImagePlacementSchema>;

export const ProductItemSchema = z
  .object({
    id: IdSchema,
    name: NameSchema,
    trimBoxMm: RectMmSchema,
    bleedInsetsMm: InsetsMmSchema,
    safeInsetsMm: InsetsMmSchema,
    placement: ImagePlacementSchema.optional(),
    quantityGroupId: IdSchema.optional(),
    locked: z.boolean(),
    aspectRatioLocked: z.boolean(),
  })
  .strict();

export type ProductItem = z.infer<typeof ProductItemSchema>;

export const GuideSpecSchema = z
  .object({
    id: IdSchema,
    axis: z.enum(['horizontal', 'vertical']),
    positionMm: MmSchema,
    locked: z.boolean(),
  })
  .strict();

/** Persistent Paper-global alignment guide expressed in millimetres. */
export type GuideSpec = z.infer<typeof GuideSpecSchema>;

const IccProfileResourceFields = {
  id: IdSchema,
  name: NameSchema,
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  byteLength: z.number().int().positive(),
  colorSpace: z.enum(['rgb', 'cmyk', 'gray']),
} as const;

export const IccProfileResourceSchema = z.discriminatedUnion('relinkState', [
  z
    .object({
      ...IccProfileResourceFields,
      relinkState: z.literal('linked'),
      blobKey: PersistedBlobKeySchema,
    })
    .strict(),
  z
    .object({
      ...IccProfileResourceFields,
      relinkState: z.literal('missing'),
      blobKey: PersistedBlobKeySchema.optional(),
    })
    .strict(),
]);

export type IccProfileResource = z.infer<typeof IccProfileResourceSchema>;

const addDuplicateIssues = (
  values: readonly string[],
  collection: 'assets' | 'profiles' | 'items' | 'guidesMm',
  field: 'id' | 'sha256',
  context: z.RefinementCtx,
) => {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (seen.has(value)) {
      context.addIssue({
        code: 'custom',
        message: `Duplicate ${field}: ${value}`,
        path: [collection, index, field],
      });
    }
    seen.add(value);
  });
};

const projectFeedInsetKeys = ['leading', 'trailing', 'crossLeft', 'crossRight'] as const;

const migrateVersionOneProject = (input: unknown): unknown => {
  if (typeof input !== 'object' || input === null) return input;
  const project = input as Record<string, unknown>;
  if (project.schemaVersion !== 1) return input;
  const profileValue = project.printProfile;
  if (typeof profileValue !== 'object' || profileValue === null) {
    return { ...project, schemaVersion: 2 };
  }
  const profile = profileValue as Record<string, unknown>;
  const hardValue = profile.hardInsetsFeedRelativeMm;
  const qualityValue = profile.qualityInsetsFeedRelativeMm;
  if (
    typeof hardValue !== 'object' ||
    hardValue === null ||
    typeof qualityValue !== 'object' ||
    qualityValue === null
  ) {
    return { ...project, schemaVersion: 2 };
  }
  const hard = hardValue as Record<string, unknown>;
  const quality = qualityValue as Record<string, unknown>;
  const migratedQuality = { ...quality };
  for (const key of projectFeedInsetKeys) {
    const hardInset = hard[key];
    const qualityInset = quality[key];
    if (typeof hardInset === 'number' && typeof qualityInset === 'number') {
      migratedQuality[key] = Math.max(hardInset, qualityInset);
    }
  }
  return {
    ...project,
    schemaVersion: 2,
    printProfile: { ...profile, qualityInsetsFeedRelativeMm: migratedQuality },
  };
};

const ProjectDocumentV2Schema = z
  .object({
    schemaVersion: z.literal(2),
    id: IdSchema,
    name: NameSchema,
    printProfile: PrintConditionProfileSchema,
    impositionInsetsMm: InsetsMmSchema,
    guidesMm: z.array(GuideSpecSchema).default([]),
    assets: z.array(AssetRecordSchema),
    profiles: z.array(IccProfileResourceSchema),
    items: z.array(ProductItemSchema),
    layoutRequest: LayoutRequestSchema,
    cropMarks: CropMarkSpecSchema,
    export: ExportSpecSchema,
    ppiThresholds: PpiThresholdsSchema.default(DEFAULT_PPI_THRESHOLDS),
    colorManagement: ColorManagementSpecSchema,
  })
  .strict()
  .superRefine((project, context) => {
    addDuplicateIssues(
      project.assets.map((asset) => asset.id),
      'assets',
      'id',
      context,
    );
    addDuplicateIssues(
      project.profiles.map((profile) => profile.id),
      'profiles',
      'id',
      context,
    );
    addDuplicateIssues(
      project.profiles.map((profile) => profile.sha256),
      'profiles',
      'sha256',
      context,
    );
    addDuplicateIssues(
      project.items.map((item) => item.id),
      'items',
      'id',
      context,
    );
    addDuplicateIssues(
      project.guidesMm.map((guide) => guide.id),
      'guidesMm',
      'id',
      context,
    );

    const paperWidthMm =
      project.printProfile.orientation === 'portrait'
        ? project.printProfile.paper.widthMm
        : project.printProfile.paper.heightMm;
    const paperHeightMm =
      project.printProfile.orientation === 'portrait'
        ? project.printProfile.paper.heightMm
        : project.printProfile.paper.widthMm;
    project.guidesMm.forEach((guide, index) => {
      const limitMm = guide.axis === 'vertical' ? paperWidthMm : paperHeightMm;
      if (guide.positionMm < 0 || guide.positionMm > limitMm) {
        context.addIssue({
          code: 'custom',
          message: `Guide position exceeds the ${guide.axis} paper axis`,
          path: ['guidesMm', index, 'positionMm'],
        });
      }
    });

    const assetIds = new Set(project.assets.map((asset) => asset.id));
    const profileIds = new Set(project.profiles.map((profile) => profile.id));

    project.items.forEach((item, index) => {
      if (item.placement !== undefined && !assetIds.has(item.placement.assetId)) {
        context.addIssue({
          code: 'custom',
          message: `Unknown placement asset: ${item.placement.assetId}`,
          path: ['items', index, 'placement', 'assetId'],
        });
      }
    });

    project.assets.forEach((asset, index) => {
      if (asset.iccProfileResourceId !== undefined && !profileIds.has(asset.iccProfileResourceId)) {
        context.addIssue({
          code: 'custom',
          message: `Unknown asset ICC profile: ${asset.iccProfileResourceId}`,
          path: ['assets', index, 'iccProfileResourceId'],
        });
      }
    });

    for (const [assetId, profileId] of Object.entries(
      project.colorManagement.inputProfileAssignments,
    )) {
      const path = ['colorManagement', 'inputProfileAssignments', assetId];
      if (!assetIds.has(assetId)) {
        context.addIssue({
          code: 'custom',
          message: `Unknown assigned asset: ${assetId}`,
          path,
        });
      }
      if (!profileIds.has(profileId)) {
        context.addIssue({
          code: 'custom',
          message: `Unknown assigned ICC profile: ${profileId}`,
          path,
        });
      }
    }

    const colorOutputProfileId = project.colorManagement.outputProfileResourceId;
    if (
      colorOutputProfileId !== undefined &&
      colorOutputProfileId !== BUILTIN_SRGB_PROFILE_ID &&
      !profileIds.has(colorOutputProfileId)
    ) {
      context.addIssue({
        code: 'custom',
        message: `Unknown color-management output profile: ${colorOutputProfileId}`,
        path: ['colorManagement', 'outputProfileResourceId'],
      });
    }

    if (
      (project.export.format === 'jpeg' || project.export.format === 'pdf') &&
      colorOutputProfileId !== undefined
    ) {
      context.addIssue({
        code: 'custom',
        message: 'JPEG/PDF output is fixed to sRGB and cannot select an output ICC profile',
        path: ['colorManagement', 'outputProfileResourceId'],
      });
    }

    if (project.layoutRequest.mode === 'mixed-size') {
      const quantityGroupIds = new Set(project.layoutRequest.groups.map((group) => group.id));
      project.items.forEach((item, index) => {
        if (item.quantityGroupId !== undefined && !quantityGroupIds.has(item.quantityGroupId)) {
          context.addIssue({
            code: 'custom',
            message: `Unknown mixed-size quantity group: ${item.quantityGroupId}`,
            path: ['items', index, 'quantityGroupId'],
          });
        }
      });
    }

    if (project.export.format === 'tiff' || project.export.format === 'png') {
      const outputProfileId = project.export.outputProfileResourceId;
      if (project.colorManagement.outputProfileResourceId !== outputProfileId) {
        context.addIssue({
          code: 'custom',
          message: 'PNG/TIFF and color-management output profiles must match',
          path: ['colorManagement', 'outputProfileResourceId'],
        });
      }

      if (outputProfileId !== BUILTIN_SRGB_PROFILE_ID) {
        const profileIndex = project.profiles.findIndex(
          (profile) => profile.id === outputProfileId,
        );
        if (profileIndex < 0) {
          context.addIssue({
            code: 'custom',
            message: `Unknown PNG/TIFF output profile: ${outputProfileId}`,
            path: ['export', 'outputProfileResourceId'],
          });
        } else if (project.profiles[profileIndex]!.colorSpace !== 'rgb') {
          context.addIssue({
            code: 'custom',
            message: 'PNG/TIFF output profile must use RGB color space',
            path: ['profiles', profileIndex, 'colorSpace'],
          });
        }
      }
    }

    const paperDimensions = getOrientedPaperDimensions(
      project.printProfile.paper,
      project.printProfile.orientation,
    );
    const hardInsets = getPrintablePageInsets(project.printProfile);
    const safetyInsets = project.printProfile.userSafetyInsetsMm;
    const impositionInsets = project.impositionInsetsMm;
    const usableWidth =
      paperDimensions.widthMm -
      hardInsets.left -
      hardInsets.right -
      safetyInsets.left -
      safetyInsets.right -
      impositionInsets.left -
      impositionInsets.right;
    const usableHeight =
      paperDimensions.heightMm -
      hardInsets.top -
      hardInsets.bottom -
      safetyInsets.top -
      safetyInsets.bottom -
      impositionInsets.top -
      impositionInsets.bottom;

    if (usableWidth <= 0 || usableHeight <= 0) {
      context.addIssue({
        code: 'custom',
        message: 'User safety and imposition insets must leave positive usable area',
        path: ['impositionInsetsMm'],
      });
    }

    project.items.forEach((item, index) => {
      const safeInsets = item.safeInsetsMm;
      if (
        safeInsets.left + safeInsets.right > item.trimBoxMm.width ||
        safeInsets.top + safeInsets.bottom > item.trimBoxMm.height
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Safe insets must fit within the trim box',
          path: ['items', index, 'safeInsetsMm'],
        });
      }
    });
  });

export const ProjectDocumentSchema = z.preprocess(
  migrateVersionOneProject,
  ProjectDocumentV2Schema,
);

export type ProjectDocument = z.infer<typeof ProjectDocumentSchema>;
