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
import { ColorManagementSpecSchema, ExportSpecSchema } from './export';
import { CropMarkSpecSchema, LayoutRequestSchema } from './layout';
import { PrintConditionProfileSchema } from './print-profile';

export const AssetRecordSchema = z
  .object({
    id: IdSchema,
    name: NameSchema,
    mimeType: NonEmptyStringSchema,
    widthPx: z.number().int().positive(),
    heightPx: z.number().int().positive(),
    exifOrientation: z.number().int().min(1).max(8).optional(),
    embeddedPpiX: z.number().finite().positive().optional(),
    embeddedPpiY: z.number().finite().positive().optional(),
    blobKey: PersistedBlobKeySchema.optional(),
    iccProfileResourceId: IdSchema.optional(),
    relinkState: z.enum(['linked', 'missing']),
  })
  .strict();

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
    fitMode: z.enum(['contain', 'cover', 'stretch', 'pixel-100', 'physical-size']),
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

export const IccProfileResourceSchema = z
  .object({
    id: IdSchema,
    name: NameSchema,
    blobKey: PersistedBlobKeySchema,
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    byteLength: z.number().int().positive(),
    colorSpace: z.enum(['rgb', 'cmyk', 'gray']),
    relinkState: z.enum(['linked', 'missing']),
  })
  .strict();

export type IccProfileResource = z.infer<typeof IccProfileResourceSchema>;

export const ProjectDocumentSchema = z
  .object({
    schemaVersion: z.number().int().positive(),
    id: IdSchema,
    name: NameSchema,
    printProfile: PrintConditionProfileSchema,
    impositionInsetsMm: InsetsMmSchema,
    assets: z.array(AssetRecordSchema),
    profiles: z.array(IccProfileResourceSchema),
    items: z.array(ProductItemSchema),
    layoutRequest: LayoutRequestSchema,
    cropMarks: CropMarkSpecSchema,
    export: ExportSpecSchema,
    colorManagement: ColorManagementSpecSchema,
  })
  .strict();

export type ProjectDocument = z.infer<typeof ProjectDocumentSchema>;
