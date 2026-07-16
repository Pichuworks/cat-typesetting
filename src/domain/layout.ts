import { z } from 'zod';
import {
  AcyclicReferenceSchema,
  IdSchema,
  JsonObjectSchema,
  MmSchema,
  NameSchema,
  NonNegativeMmSchema,
  NormalizedUnitSchema,
  PositiveMmSchema,
  RectMmSchema,
} from './common';

export const CropMarkSpecSchema = z
  .object({
    enabled: z.boolean(),
    strategy: z.enum(['auto', 'per-item', 'shared-grid']),
    style: z.enum(['single', 'double']),
    lengthMm: PositiveMmSchema,
    offsetMm: NonNegativeMmSchema,
    clearanceMm: NonNegativeMmSchema,
    strokeMm: PositiveMmSchema,
    colorMode: z.enum(['neutral-black', '100k', 'registration']),
    reserveSpace: z.enum(['automatic', 'manual', 'none']),
    collisionPolicy: z.enum(['switch-to-shared', 'shorten', 'hide-conflicting', 'error']),
  })
  .strict();

export type CropMarkSpec = z.infer<typeof CropMarkSpecSchema>;

const SpacingFields = {
  gapMm: NonNegativeMmSchema,
  cuttingChannelMm: NonNegativeMmSchema,
  spacingStrategy: z.enum(['common-cut', 'white-gap', 'independent-bleed', 'independent-channel']),
} as const;

const FixedTrimFields = {
  trimWidthMm: PositiveMmSchema,
  trimHeightMm: PositiveMmSchema,
} as const;

export const FixedSizeFixedQuantityRequestSchema = z
  .object({
    mode: z.literal('fixed-size-fixed-quantity'),
    ...FixedTrimFields,
    quantity: z.number().int().min(1),
    allowRotation: z.boolean(),
    allowScaleDown: z.boolean(),
    ...SpacingFields,
    assetShortagePolicy: z.enum(['blank', 'cycle']),
  })
  .strict();

export type FixedSizeFixedQuantityRequest = z.infer<typeof FixedSizeFixedQuantityRequestSchema>;

export const FixedSizeMaximumQuantityRequestSchema = z
  .object({
    mode: z.literal('fixed-size-maximum-quantity'),
    ...FixedTrimFields,
    allowRotation: z.boolean(),
    ...SpacingFields,
    assetShortagePolicy: z.enum(['blank', 'cycle']),
  })
  .strict();

export type FixedSizeMaximumQuantityRequest = z.infer<typeof FixedSizeMaximumQuantityRequestSchema>;

export const FixedQuantityMaximumSizeRequestSchema = z
  .object({
    mode: z.literal('fixed-quantity-maximum-size'),
    quantity: z.number().int().min(1),
    aspectRatio: z.number().finite().positive(),
    allowRotation: z.boolean(),
    ...SpacingFields,
    assetShortagePolicy: z.enum(['blank', 'cycle']),
  })
  .strict();

export type FixedQuantityMaximumSizeRequest = z.infer<typeof FixedQuantityMaximumSizeRequestSchema>;

export const MixedSizeGroupSchema = z
  .object({
    id: IdSchema,
    name: NameSchema,
    trimWidthMm: PositiveMmSchema,
    trimHeightMm: PositiveMmSchema,
    quantity: z.number().int().min(1),
    allowRotation: z.boolean(),
  })
  .strict();

export type MixedSizeGroup = z.infer<typeof MixedSizeGroupSchema>;

export const MixedSizeRequestSchema = z
  .object({
    mode: z.literal('mixed-size'),
    groups: z.array(MixedSizeGroupSchema).min(1),
    optimization: z.enum(['cut-efficiency', 'sheet-utilization']),
    ...SpacingFields,
    assetShortagePolicy: z.enum(['blank', 'cycle']),
  })
  .strict()
  .superRefine((request, context) => {
    const groupIds = new Set<string>();
    request.groups.forEach((group, index) => {
      if (groupIds.has(group.id)) {
        context.addIssue({
          code: 'custom',
          message: `Duplicate mixed-size group ID: ${group.id}`,
          path: ['groups', index, 'id'],
        });
      }
      groupIds.add(group.id);
    });
  });

export type MixedSizeRequest = z.infer<typeof MixedSizeRequestSchema>;

export const ManualLayoutRequestSchema = z.object({ mode: z.literal('manual') }).strict();

export type ManualLayoutRequest = z.infer<typeof ManualLayoutRequestSchema>;

export const LayoutRequestSchema = z.discriminatedUnion('mode', [
  FixedSizeFixedQuantityRequestSchema,
  FixedSizeMaximumQuantityRequestSchema,
  FixedQuantityMaximumSizeRequestSchema,
  MixedSizeRequestSchema,
  ManualLayoutRequestSchema,
]);

export type LayoutRequest = z.infer<typeof LayoutRequestSchema>;

const NonEmptyCodeSchema = z.string().trim().min(1);

export const LayoutDiagnosticSchema = z
  .object({
    severity: z.enum(['info', 'warning', 'error']),
    code: NonEmptyCodeSchema,
    message: z.string().trim().min(1),
    relatedItemIds: z.array(IdSchema).optional(),
    data: JsonObjectSchema.optional(),
  })
  .strict();

export type LayoutDiagnostic = z.infer<typeof LayoutDiagnosticSchema>;

export const LayoutPlacementSchema = z
  .object({
    itemId: IdSchema,
    rectMm: RectMmSchema,
    rotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    scale: z.number().finite().positive(),
  })
  .strict();

export type LayoutPlacement = z.infer<typeof LayoutPlacementSchema>;

type CutPlanNode =
  | {
      type: 'leaf';
      itemIds: string[];
      boundsMm: z.infer<typeof RectMmSchema>;
    }
  | {
      type: 'cut';
      direction: 'horizontal' | 'vertical';
      positionMm: number;
      /** Optional material strip removed by a second parallel cut. */
      channelWidthMm?: number | undefined;
      boundsMm: z.infer<typeof RectMmSchema>;
      first: CutPlanNode;
      second: CutPlanNode;
    };

const RecursiveCutPlanSchema: z.ZodType<CutPlanNode> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z
      .object({
        type: z.literal('leaf'),
        itemIds: z.array(IdSchema),
        boundsMm: RectMmSchema,
      })
      .strict(),
    z
      .object({
        type: z.literal('cut'),
        direction: z.enum(['horizontal', 'vertical']),
        positionMm: MmSchema,
        channelWidthMm: PositiveMmSchema.optional(),
        boundsMm: RectMmSchema,
        first: RecursiveCutPlanSchema,
        second: RecursiveCutPlanSchema,
      })
      .strict(),
  ]),
);

export const CutPlanSchema = AcyclicReferenceSchema.pipe(RecursiveCutPlanSchema);

export type CutPlan = z.infer<typeof CutPlanSchema>;

export const LayoutResultSchema = z
  .object({
    success: z.boolean(),
    geometricFit: z.boolean(),
    processingFit: z.boolean(),
    utilization: NormalizedUnitSchema,
    scaleApplied: z.number().finite().positive(),
    requiredBoundsMm: RectMmSchema,
    availableBoundsMm: RectMmSchema,
    diagnostics: z.array(LayoutDiagnosticSchema),
    placements: z.array(LayoutPlacementSchema),
    cutPlan: CutPlanSchema.optional(),
  })
  .strict();

export type LayoutResult = z.infer<typeof LayoutResultSchema>;
