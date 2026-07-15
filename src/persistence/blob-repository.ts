import type { StudioDatabase } from './database';

type BlobStoreName = 'assets' | 'profiles' | 'previews' | 'staging';

const saveBlob = async (
  database: StudioDatabase,
  storeName: BlobStoreName,
  key: string,
  blob: Blob,
) => {
  if (key.trim().length === 0) throw new RangeError('Blob key must not be empty');
  await database.put(storeName, blob, key);
};

const loadBlob = (database: StudioDatabase, storeName: BlobStoreName, key: string) =>
  database.get(storeName, key);

const removeBlob = (database: StudioDatabase, storeName: BlobStoreName, key: string) =>
  database.delete(storeName, key);

export const saveAssetBlob = (database: StudioDatabase, key: string, blob: Blob) =>
  saveBlob(database, 'assets', key, blob);
export const loadAssetBlob = (database: StudioDatabase, key: string) =>
  loadBlob(database, 'assets', key);
export const removeAssetBlob = (database: StudioDatabase, key: string) =>
  removeBlob(database, 'assets', key);

export const saveProfileBlob = (database: StudioDatabase, key: string, blob: Blob) =>
  saveBlob(database, 'profiles', key, blob);
export const loadProfileBlob = (database: StudioDatabase, key: string) =>
  loadBlob(database, 'profiles', key);
export const removeProfileBlob = (database: StudioDatabase, key: string) =>
  removeBlob(database, 'profiles', key);

export const savePreviewBlob = (database: StudioDatabase, key: string, blob: Blob) =>
  saveBlob(database, 'previews', key, blob);
export const loadPreviewBlob = (database: StudioDatabase, key: string) =>
  loadBlob(database, 'previews', key);
export const removePreviewBlob = (database: StudioDatabase, key: string) =>
  removeBlob(database, 'previews', key);

export const saveStagingBlob = (database: StudioDatabase, key: string, blob: Blob) =>
  saveBlob(database, 'staging', key, blob);
export const loadStagingBlob = (database: StudioDatabase, key: string) =>
  loadBlob(database, 'staging', key);
export const removeStagingBlob = (database: StudioDatabase, key: string) =>
  removeBlob(database, 'staging', key);
