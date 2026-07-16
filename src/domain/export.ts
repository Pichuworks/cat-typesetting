import { z } from 'zod';
import { CanonicalRecordKeySchema, IdSchema } from './common';

/** Stable identifier for the bundled sRGB output profile. */
export const BUILTIN_SRGB_PROFILE_ID = 'builtin-srgb';

/** Float XYZ D50 profile-connection space used for high-precision composition. */
export const WORKING_SPACE_XYZ_D50_FLOAT = 'xyz-d50-float';

const DangerousAssignmentKeys = ['__proto__', 'prototype', 'constructor'] as const;

const InputProfileAssignmentsInputSchema = z.custom<Record<string, unknown>>(
  (value): value is Record<string, unknown> => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return false;
    }

    try {
      const prototype: unknown = Object.getPrototypeOf(value);
      return (
        (prototype === Object.prototype || prototype === null) &&
        DangerousAssignmentKeys.every((key) => !Object.hasOwn(value, key))
      );
    } catch {
      return false;
    }
  },
  { message: 'Expected a canonical assignment record without dangerous keys' },
);

const InputProfileAssignmentsSchema = InputProfileAssignmentsInputSchema.pipe(
  z.record(CanonicalRecordKeySchema, IdSchema),
);

export const ColorManagementSpecSchema = z
  .object({
    workingSpaceId: IdSchema,
    outputProfileResourceId: IdSchema.optional(),
    renderingIntent: z.enum([
      'perceptual',
      'relative-colorimetric',
      'absolute-colorimetric',
      'saturation',
    ]),
    blackPointCompensation: z.boolean(),
    inputProfileAssignments: InputProfileAssignmentsSchema,
  })
  .strict();

export type ColorManagementSpec = z.infer<typeof ColorManagementSpecSchema>;

const ExportPpiSchema = z.number().int().positive().max(2400);
const ExportRangeSchema = z.enum(['printable-box', 'paper-box']);

export const JpegExportSpecSchema = z
  .object({
    format: z.literal('jpeg'),
    ppi: ExportPpiSchema,
    range: ExportRangeSchema,
    quality: z.number().int().min(1).max(100),
    colorSpace: z.literal('srgb'),
    bitsPerSample: z.literal(8),
  })
  .strict();

export type JpegExportSpec = z.infer<typeof JpegExportSpecSchema>;

export const PngExportSpecSchema = z
  .object({
    format: z.literal('png'),
    ppi: ExportPpiSchema,
    range: ExportRangeSchema,
    bitsPerSample: z.literal(16),
    colorModel: z.literal('rgb'),
    compression: z.literal('deflate'),
    outputProfileResourceId: IdSchema,
  })
  .strict();

export type PngExportSpec = z.infer<typeof PngExportSpecSchema>;

export const PdfExportSpecSchema = z
  .object({
    format: z.literal('pdf'),
    ppi: ExportPpiSchema,
    range: ExportRangeSchema,
    bitsPerSample: z.literal(8),
    colorSpace: z.literal('srgb'),
    rasterFormat: z.literal('png'),
  })
  .strict();

export type PdfExportSpec = z.infer<typeof PdfExportSpecSchema>;

export const TiffExportSpecSchema = z
  .object({
    format: z.literal('tiff'),
    ppi: ExportPpiSchema,
    range: ExportRangeSchema,
    bitsPerSample: z.literal(16),
    colorModel: z.literal('rgb'),
    compression: z.literal('deflate'),
    outputProfileResourceId: IdSchema,
  })
  .strict();

export type TiffExportSpec = z.infer<typeof TiffExportSpecSchema>;

export const ExportSpecSchema = z.discriminatedUnion('format', [
  JpegExportSpecSchema,
  PngExportSpecSchema,
  PdfExportSpecSchema,
  TiffExportSpecSchema,
]);

export type ExportSpec = z.infer<typeof ExportSpecSchema>;
