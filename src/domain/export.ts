import { z } from 'zod';
import { CanonicalRecordKeySchema, IdSchema } from './common';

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
    inputProfileAssignments: z.record(CanonicalRecordKeySchema, IdSchema),
  })
  .strict();

export type ColorManagementSpec = z.infer<typeof ColorManagementSpecSchema>;

const ExportPpiSchema = z.number().finite().positive().max(2400);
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
  TiffExportSpecSchema,
]);

export type ExportSpec = z.infer<typeof ExportSpecSchema>;
