import {
  migrateLegacyPrintProfileQualityInsets,
  PrintConditionProfileSchema,
  type PrintConditionProfile,
} from './print-profile';

export const parsePrintProfileJson = (json: string): PrintConditionProfile => {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    throw new Error('Invalid print profile JSON', { cause: error });
  }

  const result = PrintConditionProfileSchema.safeParse(
    migrateLegacyPrintProfileQualityInsets(value),
  );
  if (!result.success) {
    throw new Error(`Print profile validation failed: ${result.error.message}`, {
      cause: result.error,
    });
  }
  return result.data;
};

export const serializePrintProfileJson = (profile: PrintConditionProfile): string =>
  JSON.stringify(PrintConditionProfileSchema.parse(profile), null, 2);
