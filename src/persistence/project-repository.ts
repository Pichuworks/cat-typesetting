import type { AssetRecord, IccProfileResource, ProjectDocument } from '@/domain/project';
import { ProjectDocumentSchema } from '@/domain/project';
import type { StudioDatabase } from './database';

export const CURRENT_PROJECT_KEY = 'current-project-id';

export interface RestoredProject {
  project: ProjectDocument;
  missingAssetIds: string[];
  missingProfileIds: string[];
}

const markMissingAsset = (asset: AssetRecord): AssetRecord =>
  asset.relinkState === 'missing'
    ? asset
    : { ...asset, relinkState: 'missing', blobKey: asset.blobKey };

const markMissingProfile = (profile: IccProfileResource): IccProfileResource =>
  profile.relinkState === 'missing'
    ? profile
    : { ...profile, relinkState: 'missing', blobKey: profile.blobKey };

/** Atomically store validated project JSON and the current-project pointer. */
export async function saveCurrentProject(
  database: StudioDatabase,
  project: ProjectDocument,
): Promise<void> {
  const snapshot = ProjectDocumentSchema.parse(project);
  const transaction = database.transaction(['projects', 'settings'], 'readwrite');
  await Promise.all([
    transaction
      .objectStore('projects')
      .put({ id: snapshot.id, project: snapshot, savedAt: Date.now() }, snapshot.id),
    transaction.objectStore('settings').put(snapshot.id, CURRENT_PROJECT_KEY),
  ]);
  await transaction.done;
}

/** Restore project JSON and mark resource records whose local Blobs are absent. */
export async function loadCurrentProject(
  database: StudioDatabase,
): Promise<RestoredProject | undefined> {
  const projectId = await database.get('settings', CURRENT_PROJECT_KEY);
  if (projectId === undefined) return undefined;
  const record = await database.get('projects', projectId);
  if (record === undefined) return undefined;
  return resolveProjectResources(database, record.project);
}

/** Validate project metadata and resolve every local Blob reference against IndexedDB. */
export async function resolveProjectResources(
  database: StudioDatabase,
  input: ProjectDocument,
): Promise<RestoredProject> {
  const parsed = ProjectDocumentSchema.parse(input);
  const assetAvailability = await Promise.all(
    parsed.assets.map(async (asset) => ({
      asset,
      available:
        asset.blobKey !== undefined &&
        (await database.getKey('assets', asset.blobKey)) !== undefined,
    })),
  );
  const profileAvailability = await Promise.all(
    parsed.profiles.map(async (profile) => ({
      profile,
      available:
        profile.blobKey !== undefined &&
        (await database.getKey('profiles', profile.blobKey)) !== undefined,
    })),
  );
  const missingAssetIds = assetAvailability
    .filter(({ available }) => !available)
    .map(({ asset }) => asset.id);
  const missingProfileIds = profileAvailability
    .filter(({ available }) => !available)
    .map(({ profile }) => profile.id);
  const project = ProjectDocumentSchema.parse({
    ...parsed,
    assets: assetAvailability.map(({ asset, available }) =>
      available ? asset : markMissingAsset(asset),
    ),
    profiles: profileAvailability.map(({ profile, available }) =>
      available ? profile : markMissingProfile(profile),
    ),
  });
  return { project, missingAssetIds, missingProfileIds };
}

export const loadProjectById = async (
  database: StudioDatabase,
  projectId: string,
): Promise<ProjectDocument | undefined> => {
  const record = await database.get('projects', projectId);
  return record === undefined ? undefined : ProjectDocumentSchema.parse(record.project);
};
