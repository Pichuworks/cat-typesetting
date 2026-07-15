import { z } from 'zod';
import {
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
  .strict();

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

type CutPlanNode = {
  id: string;
  operation: 'sequence' | 'horizontal-cut' | 'vertical-cut';
  positionMm?: number | undefined;
  itemIds: string[];
  children: CutPlanNode[];
};

type ObjectVisit = {
  value: object;
  exiting: boolean;
};

const isObjectReference = (value: unknown): value is object =>
  typeof value === 'object' && value !== null;

const hasReferenceCycle = (value: unknown): boolean => {
  if (!isObjectReference(value)) {
    return false;
  }

  const active = new WeakSet<object>();
  const complete = new WeakSet<object>();
  const stack: ObjectVisit[] = [{ value, exiting: false }];

  while (stack.length > 0) {
    const visit = stack.pop();
    if (visit === undefined) {
      continue;
    }

    if (visit.exiting) {
      active.delete(visit.value);
      complete.add(visit.value);
      continue;
    }

    if (complete.has(visit.value)) {
      continue;
    }

    if (active.has(visit.value)) {
      return true;
    }

    active.add(visit.value);
    stack.push({ value: visit.value, exiting: true });

    for (const child of Object.values(visit.value)) {
      if (isObjectReference(child)) {
        stack.push({ value: child, exiting: false });
      }
    }
  }

  return false;
};

const AcyclicReferenceSchema = z.unknown().superRefine((value, context) => {
  if (hasReferenceCycle(value)) {
    context.addIssue({
      code: 'custom',
      message: 'Cyclic references are not supported',
      fatal: true,
    });
  }
});

const RecursiveCutPlanSchema: z.ZodType<CutPlanNode> = z.lazy(() =>
  z
    .object({
      id: IdSchema,
      operation: z.enum(['sequence', 'horizontal-cut', 'vertical-cut']),
      positionMm: MmSchema.optional(),
      itemIds: z.array(IdSchema),
      children: z.array(RecursiveCutPlanSchema),
    })
    .strict(),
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
