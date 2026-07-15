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
export const CanonicalRecordKeySchema = z
  .string()
  .min(1)
  .refine((value) => value === value.trim(), {
    message: 'Record keys must not contain surrounding whitespace',
  });
export const PersistedBlobKeySchema = NonEmptyStringSchema.refine(
  (value) => !value.toLowerCase().startsWith('blob:'),
  { message: 'Runtime blob URLs cannot be persisted as resource keys' },
);

export type JsonValue = string | number | boolean | null | JsonValue[] | JsonObject;
export type JsonObject = { [key: string]: JsonValue };

export const MAX_SERIALIZABLE_DEPTH = 128;
export const MAX_SERIALIZABLE_NODES = 100000;

type ObjectVisit = {
  value: unknown;
  depth: number;
  exiting: boolean;
};

const isObjectReference = (value: unknown): value is object =>
  typeof value === 'object' && value !== null;

const isAccessorDescriptor = (descriptor: PropertyDescriptor) =>
  'get' in descriptor || 'set' in descriptor;

const isPlainObjectReference = (value: object): boolean => {
  try {
    const prototype: unknown = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
  } catch {
    return false;
  }
};

const getOwnDescriptors = (value: object): PropertyDescriptorMap | undefined => {
  try {
    return Object.getOwnPropertyDescriptors(value);
  } catch {
    return undefined;
  }
};

const getArrayIndex = (key: string, length: number): number | undefined => {
  const index = Number(key);
  return Number.isInteger(index) && index >= 0 && index < length && String(index) === key
    ? index
    : undefined;
};

const isJsonPrimitive = (value: unknown): value is string | number | boolean | null =>
  value === null ||
  typeof value === 'string' ||
  typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value));

const validateBoundedValue = (
  root: unknown,
  mode: 'reference' | 'json',
  requireObjectRoot = false,
): boolean => {
  if (
    requireObjectRoot &&
    (!isObjectReference(root) || Array.isArray(root) || !isPlainObjectReference(root))
  ) {
    return false;
  }

  const active = new WeakSet<object>();
  const complete = new WeakSet<object>();
  const stack: ObjectVisit[] = [{ value: root, depth: 0, exiting: false }];
  let nodeCount = 0;

  while (stack.length > 0) {
    const visit = stack.pop();
    if (visit === undefined) {
      continue;
    }

    if (visit.exiting) {
      if (isObjectReference(visit.value)) {
        active.delete(visit.value);
        complete.add(visit.value);
      }
      continue;
    }

    if (visit.depth > MAX_SERIALIZABLE_DEPTH) {
      return false;
    }

    if (!isObjectReference(visit.value)) {
      nodeCount += 1;
      if (nodeCount > MAX_SERIALIZABLE_NODES) {
        return false;
      }
      if (mode === 'json' && !isJsonPrimitive(visit.value)) {
        return false;
      }
      continue;
    }

    if (complete.has(visit.value)) {
      continue;
    }
    if (active.has(visit.value)) {
      return false;
    }

    nodeCount += 1;
    if (nodeCount > MAX_SERIALIZABLE_NODES) {
      return false;
    }

    const descriptors = getOwnDescriptors(visit.value);
    if (descriptors === undefined) {
      return false;
    }

    active.add(visit.value);
    stack.push({ value: visit.value, depth: visit.depth, exiting: true });

    const keys = Reflect.ownKeys(descriptors);
    if (mode === 'json' && Array.isArray(visit.value)) {
      const lengthDescriptor = descriptors.length;
      const length: unknown = lengthDescriptor?.value;
      if (
        typeof length !== 'number' ||
        !Number.isSafeInteger(length) ||
        length < 0 ||
        length > MAX_SERIALIZABLE_NODES
      ) {
        return false;
      }

      for (let index = 0; index < length; index += 1) {
        if (!Object.hasOwn(descriptors, String(index))) {
          return false;
        }
      }

      for (const key of keys) {
        if (key === 'length') {
          continue;
        }
        if (typeof key !== 'string' || getArrayIndex(key, length) === undefined) {
          return false;
        }
        const descriptor = descriptors[key];
        if (descriptor === undefined || isAccessorDescriptor(descriptor)) {
          return false;
        }
        stack.push({ value: descriptor.value, depth: visit.depth + 1, exiting: false });
      }
      continue;
    }

    if (mode === 'json' && !isPlainObjectReference(visit.value)) {
      return false;
    }

    for (const key of keys) {
      if (Array.isArray(visit.value) && key === 'length') {
        continue;
      }
      const descriptor = descriptors[key as keyof PropertyDescriptorMap];
      if (descriptor === undefined || isAccessorDescriptor(descriptor)) {
        return false;
      }
      if (mode === 'json' && (typeof key !== 'string' || descriptor.enumerable !== true)) {
        return false;
      }
      stack.push({ value: descriptor.value, depth: visit.depth + 1, exiting: false });
    }
  }

  return true;
};

export const AcyclicReferenceSchema = z.custom<unknown>(
  (value) => validateBoundedValue(value, 'reference'),
  { message: 'Value contains a cycle, accessor, or exceeds traversal limits' },
);

export const JsonValueSchema: z.ZodType<JsonValue> = z.custom<JsonValue>(
  (value): value is JsonValue => validateBoundedValue(value, 'json'),
  { message: 'Expected a bounded JSON value' },
);

export const JsonObjectSchema: z.ZodType<JsonObject> = z.custom<JsonObject>(
  (value): value is JsonObject => validateBoundedValue(value, 'json', true),
  { message: 'Expected a bounded JSON object' },
);
