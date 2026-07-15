import { z } from 'zod';

export const MmSchema = z.number().finite();
export const NonNegativeMmSchema = MmSchema.min(0);
export const PositiveMmSchema = MmSchema.positive();

export const RectMmSchema = z
  .object({
    x: MmSchema,
    y: MmSchema,
    width: NonNegativeMmSchema,
    height: NonNegativeMmSchema,
  })
  .strict();

export type RectMm = z.infer<typeof RectMmSchema>;

export const InsetsMmSchema = z
  .object({
    top: NonNegativeMmSchema,
    right: NonNegativeMmSchema,
    bottom: NonNegativeMmSchema,
    left: NonNegativeMmSchema,
  })
  .strict();

export type InsetsMm = z.infer<typeof InsetsMmSchema>;

export const FeedRelativeInsetsMmSchema = z
  .object({
    leading: NonNegativeMmSchema,
    trailing: NonNegativeMmSchema,
    crossLeft: NonNegativeMmSchema,
    crossRight: NonNegativeMmSchema,
  })
  .strict();

export type FeedRelativeInsetsMm = z.infer<typeof FeedRelativeInsetsMmSchema>;

export const NormalizedUnitSchema = z.number().finite().min(0).max(1);
export const NonEmptyStringSchema = z.string().trim().min(1);
export const IdSchema = NonEmptyStringSchema;
export const NameSchema = NonEmptyStringSchema;
export const PersistedBlobKeySchema = NonEmptyStringSchema.refine(
  (value) => !value.toLowerCase().startsWith('blob:'),
  { message: 'Runtime blob URLs cannot be persisted as resource keys' },
);

export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
export type JsonObject = { [key: string]: JsonValue };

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

export const AcyclicReferenceSchema = z.unknown().superRefine((value, context) => {
  if (hasReferenceCycle(value)) {
    context.addIssue({
      code: 'custom',
      message: 'Cyclic references are not supported',
      fatal: true,
    });
  }
});

const PlainObjectSchema = z.custom<Record<string, unknown>>(
  (value) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return false;
    }

    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  },
  { message: 'Expected a plain JSON object' },
);

const RecursiveJsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(RecursiveJsonValueSchema),
    RecursiveJsonObjectSchema,
  ]),
);

const RecursiveJsonObjectSchema: z.ZodType<JsonObject> = PlainObjectSchema.pipe(
  z.record(z.string(), RecursiveJsonValueSchema),
);

export const JsonValueSchema: z.ZodType<JsonValue> =
  AcyclicReferenceSchema.pipe(RecursiveJsonValueSchema);

export const JsonObjectSchema: z.ZodType<JsonObject> =
  AcyclicReferenceSchema.pipe(RecursiveJsonObjectSchema);
