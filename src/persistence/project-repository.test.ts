/// <reference types="node" />
import 'fake-indexeddb/auto';
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
import {
  loadAssetBlob,
  loadProfileBlob,
  removeAssetBlob,
  saveAssetBlob,
  saveProfileBlob,
} from './blob-repository';
import { deleteStudioDatabase, openStudioDatabase, type StudioDatabase } from './database';
import {
  loadCurrentProject,
  resolveProjectResources,
  saveCurrentProject,
} from './project-repository';

const databaseNames: string[] = [];
const openDatabases: StudioDatabase[] = [];
const uniqueDatabaseName = () => {
  const name = `studio-test-${crypto.randomUUID()}`;
  databaseNames.push(name);
  return name;
};

const openTestDatabase = async () => {
  const database = await openStudioDatabase(uniqueDatabaseName());
  openDatabases.push(database);
  return database;
};

afterEach(async () => {
  openDatabases.splice(0).forEach((database) => database.close());
  await Promise.all(databaseNames.splice(0).map((name) => deleteStudioDatabase(name)));
});

test('restores project JSON and original blobs separately', async () => {
  const database = await openTestDatabase();
  const project = makeProject();
  const asset = new NodeBlob(['original-image'], { type: 'image/tiff' });
  const profile = new NodeBlob(['icc-profile'], { type: 'application/vnd.iccprofile' });
  await saveAssetBlob(database, project.assets[0]!.blobKey!, asset as unknown as Blob);
  await saveProfileBlob(database, project.profiles[0]!.blobKey!, profile as unknown as Blob);
  await saveCurrentProject(database, project);

  const restored = await loadCurrentProject(database);
  expect(restored?.project).toEqual(project);
  expect(restored?.missingAssetIds).toEqual([]);
  expect(restored?.missingProfileIds).toEqual([]);
  expect('objectUrl' in (restored?.project.assets[0] ?? {})).toBe(false);
  const restoredAsset = await loadAssetBlob(database, project.assets[0]!.blobKey!);
  const restoredProfile = await loadProfileBlob(database, project.profiles[0]!.blobKey!);
  expect(restoredAsset?.size).toBe(asset.size);
  expect(restoredAsset?.type).toBe(asset.type);
  expect(restoredProfile?.size).toBe(profile.size);
  expect(restoredProfile?.type).toBe(profile.type);
});

test('marks a lost original resource for explicit relinking', async () => {
  const database = await openTestDatabase();
  const project = makeProject();
  await saveAssetBlob(
    database,
    project.assets[0]!.blobKey!,
    new NodeBlob(['image']) as unknown as Blob,
  );
  await saveProfileBlob(
    database,
    project.profiles[0]!.blobKey!,
    new NodeBlob(['profile']) as unknown as Blob,
  );
  await saveCurrentProject(database, project);
  await removeAssetBlob(database, project.assets[0]!.blobKey!);

  const restored = await loadCurrentProject(database);
  expect(restored?.missingAssetIds).toEqual(['asset-1']);
  expect(restored?.project.assets[0]?.relinkState).toBe('missing');
  expect(restored?.project.assets[0]?.blobKey).toBe(project.assets[0]!.blobKey);
});

test('resolves an imported JSON project against resources already present in this browser', async () => {
  const database = await openTestDatabase();
  const project = makeProject();
  await saveAssetBlob(
    database,
    project.assets[0]!.blobKey!,
    new NodeBlob(['image']) as unknown as Blob,
  );

  const resolved = await resolveProjectResources(database, project);

  expect(resolved.missingAssetIds).toEqual([]);
  expect(resolved.missingProfileIds).toEqual(['profile-1']);
  expect(resolved.project.assets[0]?.relinkState).toBe('linked');
  expect(resolved.project.profiles[0]?.relinkState).toBe('missing');
  expect(resolved.project.items[0]?.placement?.assetId).toBe('asset-1');
});
