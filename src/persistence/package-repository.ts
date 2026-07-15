import { loadAssetBlob, loadPreviewBlob, loadProfileBlob } from './blob-repository';
import type { StudioDatabase } from './database';
import { CURRENT_PROJECT_KEY } from './project-repository';
import type { ImportedProjectPackage, ProjectPackageResourceReader } from './project-package';

export const createDatabasePackageResourceReader = (
  database: StudioDatabase,
): ProjectPackageResourceReader => ({
  loadAsset: (blobKey) => loadAssetBlob(database, blobKey),
  loadProfile: (blobKey) => loadProfileBlob(database, blobKey),
  loadPreview: (assetId) => loadPreviewBlob(database, `preview:${assetId}`),
});

/** Atomically install all validated package resources and select its project. */
export async function installProjectPackage(
  database: StudioDatabase,
  imported: ImportedProjectPackage,
): Promise<void> {
  const transaction = database.transaction(
    ['assets', 'profiles', 'previews', 'projects', 'settings'],
    'readwrite',
  );
  const writes: Promise<unknown>[] = [
    transaction.objectStore('projects').put(
      {
        id: imported.project.id,
        project: imported.project,
        savedAt: Date.now(),
      },
      imported.project.id,
    ),
    transaction.objectStore('settings').put(imported.project.id, CURRENT_PROJECT_KEY),
    ...imported.assets.map(({ blobKey, blob }) =>
      transaction.objectStore('assets').put(blob, blobKey),
    ),
    ...imported.profiles.map(({ blobKey, blob }) =>
      transaction.objectStore('profiles').put(blob, blobKey),
    ),
    ...imported.previews.map(({ blobKey, blob }) =>
      transaction.objectStore('previews').put(blob, blobKey),
    ),
  ];
  await Promise.all(writes);
  await transaction.done;
}
