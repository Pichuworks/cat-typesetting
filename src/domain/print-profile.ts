import { z } from 'zod';
import {
  FeedRelativeInsetsMmSchema,
  IdSchema,
  InsetsMmSchema,
  MmSchema,
  NameSchema,
  NonEmptyStringSchema,
  PositiveMmSchema,
} from './common';

export const PaperSpecSchema = z
  .object({
    id: IdSchema,
    name: NameSchema,
    widthMm: PositiveMmSchema,
    heightMm: PositiveMmSchema,
  })
  .strict();

export type PaperSpec = z.infer<typeof PaperSpecSchema>;

export const PrinterSpecSchema = z
  .object({
    manufacturer: NonEmptyStringSchema,
    model: NonEmptyStringSchema,
  })
  .strict();

export type PrinterSpec = z.infer<typeof PrinterSpecSchema>;

export const PrintWorkflowSchema = z
  .object({
    application: z.enum(['epson-print-layout', 'epson-driver', 'canon-driver', 'fiery', 'generic']),
    controller: NonEmptyStringSchema.optional(),
  })
  .strict();

export type PrintWorkflow = z.infer<typeof PrintWorkflowSchema>;

export const PrintConditionSchema = z
  .object({
    feedSource: NonEmptyStringSchema.optional(),
    mediaClass: NonEmptyStringSchema.optional(),
    duplex: z.boolean(),
    borderless: z.boolean(),
    feedEdge: z.enum(['short', 'long']),
  })
  .strict();

export type PrintCondition = z.infer<typeof PrintConditionSchema>;

export const PrintCalibrationSchema = z
  .object({
    offsetX: MmSchema,
    offsetY: MmSchema,
    scaleX: z.number().finite().positive().optional(),
    scaleY: z.number().finite().positive().optional(),
  })
  .strict();

export type PrintCalibration = z.infer<typeof PrintCalibrationSchema>;

export const OutputRecipeSchema = z
  .object({
    canvas: z.enum(['printable-area-raster', 'full-sheet-pdf']),
    downstreamScaling: z.enum(['fit-printable-area', 'actual-size', 'none']),
  })
  .strict();

export type OutputRecipe = z.infer<typeof OutputRecipeSchema>;

export const PrintConditionProfileSchema = z
  .object({
    id: IdSchema,
    name: NameSchema,
    paper: PaperSpecSchema,
    printer: PrinterSpecSchema,
    workflow: PrintWorkflowSchema,
    orientation: z.enum(['portrait', 'landscape']),
    condition: PrintConditionSchema,
    hardInsetsFeedRelativeMm: FeedRelativeInsetsMmSchema,
    qualityInsetsFeedRelativeMm: FeedRelativeInsetsMmSchema.optional(),
    userSafetyInsetsMm: InsetsMmSchema,
    calibration: PrintCalibrationSchema,
    outputRecipe: OutputRecipeSchema,
    source: z.enum(['factory-preset', 'user-created', 'measured']),
    exampleValueNotice: z.boolean(),
    requiresMeasurement: z.boolean(),
  })
  .strict();

export type PrintConditionProfile = z.infer<typeof PrintConditionProfileSchema>;
