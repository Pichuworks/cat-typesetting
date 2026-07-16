import { PrintConditionProfileSchema, type PrintConditionProfile } from '@/domain/print-profile';
import type { StoredPrintProfileRecord, StudioDatabase } from './database';

const validatedUserProfile = (profile: PrintConditionProfile) => {
  const parsed = PrintConditionProfileSchema.parse(profile);
  if (parsed.source === 'factory-preset') {
    throw new Error('Factory print profiles cannot be stored as user profiles');
  }
  return parsed;
};

/** Save one reusable user-created or measured print condition. */
export async function savePrintProfile(
  database: StudioDatabase,
  profile: PrintConditionProfile,
): Promise<StoredPrintProfileRecord> {
  const parsed = validatedUserProfile(profile);
  const record = { id: parsed.id, profile: parsed, savedAt: Date.now() };
  await database.put('printProfiles', record, parsed.id);
  return {
    ...record,
    profile: PrintConditionProfileSchema.parse(record.profile),
  };
}

/** List reusable profiles with newest saves first. */
export async function listPrintProfiles(
  database: StudioDatabase,
): Promise<StoredPrintProfileRecord[]> {
  const records = await database.getAll('printProfiles');
  return records
    .map((record) => ({
      ...record,
      profile: validatedUserProfile(record.profile),
    }))
    .sort(
      (left, right) =>
        right.savedAt - left.savedAt || left.profile.name.localeCompare(right.profile.name),
    );
}

export const removePrintProfile = (database: StudioDatabase, id: string): Promise<void> =>
  database.delete('printProfiles', id);
