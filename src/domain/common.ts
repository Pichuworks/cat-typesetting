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

export const JsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(JsonValueSchema),
    JsonObjectSchema,
  ]),
);

export const JsonObjectSchema: z.ZodType<JsonObject> = PlainObjectSchema.pipe(
  z.record(z.string(), JsonValueSchema),
);
