import { z } from 'zod';
import {
  FeedRelativeInsetsMmSchema,
  IdSchema,
  InsetsMmSchema,
  MmSchema,
  NameSchema,
  NonEmptyStringSchema,
  PositiveMmSchema,
  type InsetsMm,
} from './common';
import { feedRelativeToPageInsets, getOrientedPaperDimensions } from '@/geometry/feed-insets';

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

export type PrintOrientation = 'portrait' | 'landscape';
export type FeedEdge = 'short' | 'long';

const feedInsetKeys = ['leading', 'trailing', 'crossLeft', 'crossRight'] as const;

/** Normalize the pre-v2 quality-inset relationship before strict profile validation. */
export const migrateLegacyPrintProfileQualityInsets = (input: unknown): unknown => {
  if (typeof input !== 'object' || input === null) return input;
  const profile = input as Record<string, unknown>;
  const hardValue = profile.hardInsetsFeedRelativeMm;
  const qualityValue = profile.qualityInsetsFeedRelativeMm;
  if (
    typeof hardValue !== 'object' ||
    hardValue === null ||
    typeof qualityValue !== 'object' ||
    qualityValue === null
  ) {
    return input;
  }
  const hard = hardValue as Record<string, unknown>;
  const quality = qualityValue as Record<string, unknown>;
  const migratedQuality = { ...quality };
  let changed = false;
  for (const key of feedInsetKeys) {
    const hardInset = hard[key];
    const qualityInset = quality[key];
    if (
      typeof hardInset === 'number' &&
      typeof qualityInset === 'number' &&
      qualityInset < hardInset
    ) {
      migratedQuality[key] = hardInset;
      changed = true;
    }
  }
  return changed ? { ...profile, qualityInsetsFeedRelativeMm: migratedQuality } : input;
};

const leavesPositiveArea = (dimensions: { widthMm: number; heightMm: number }, insets: InsetsMm) =>
  dimensions.widthMm - insets.left - insets.right > 0 &&
  dimensions.heightMm - insets.top - insets.bottom > 0;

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
  .strict()
  .superRefine((profile, context) => {
    const dimensions = getOrientedPaperDimensions(profile.paper, profile.orientation);
    const feedEdge = profile.condition.feedEdge;
    const candidates = [
      ['hardInsetsFeedRelativeMm', profile.hardInsetsFeedRelativeMm],
      ['qualityInsetsFeedRelativeMm', profile.qualityInsetsFeedRelativeMm],
    ] as const;

    for (const [field, feedInsets] of candidates) {
      if (
        feedInsets !== undefined &&
        !leavesPositiveArea(
          dimensions,
          feedRelativeToPageInsets(feedInsets, profile.orientation, feedEdge),
        )
      ) {
        context.addIssue({
          code: 'custom',
          message: `${field} must leave positive printable width and height`,
          path: [field],
        });
      }
    }

    const hardInsets = feedRelativeToPageInsets(
      profile.hardInsetsFeedRelativeMm,
      profile.orientation,
      feedEdge,
    );
    const qualityInsets = profile.qualityInsetsFeedRelativeMm;
    if (qualityInsets !== undefined) {
      for (const key of feedInsetKeys) {
        if (qualityInsets[key] < profile.hardInsetsFeedRelativeMm[key]) {
          context.addIssue({
            code: 'custom',
            message: 'Quality warning insets must not be smaller than hard insets',
            path: ['qualityInsetsFeedRelativeMm', key],
          });
        }
      }
    }
    const userSafety = profile.userSafetyInsetsMm;
    if (
      dimensions.widthMm -
        hardInsets.left -
        hardInsets.right -
        userSafety.left -
        userSafety.right <=
        0 ||
      dimensions.heightMm -
        hardInsets.top -
        hardInsets.bottom -
        userSafety.top -
        userSafety.bottom <=
        0
    ) {
      context.addIssue({
        code: 'custom',
        message: 'User safety insets must leave positive printable width and height',
        path: ['userSafetyInsetsMm'],
      });
    }
  });

export type PrintConditionProfile = z.infer<typeof PrintConditionProfileSchema>;
