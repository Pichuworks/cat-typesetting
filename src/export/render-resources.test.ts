/// <reference types="node" />
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
import { saveAssetBlob, saveProfileBlob } from '@/persistence/blob-repository';
import { deleteStudioDatabase, openStudioDatabase } from '@/persistence/database';
import { buildRenderPlan } from '@/rendering';
import { loadProfessionalRenderJob } from './render-resources';

const databaseName = 'professional-render-resources-test';
const openDatabases: Array<Awaited<ReturnType<typeof openStudioDatabase>>> = [];

afterEach(async () => {
  openDatabases.splice(0).forEach((database) => database.close());
  await deleteStudioDatabase(databaseName);
});

const openTestDatabase = async () => {
  const database = await openStudioDatabase(databaseName);
  openDatabases.push(database);
  return database;
};

test('loads byte-identical plan resources without preview proxies', async () => {
  const database = await openTestDatabase();
  const project = makeProject();
  await saveAssetBlob(
    database,
    'assets/asset-1',
    new NodeBlob([new Uint8Array([1, 2, 3])]) as unknown as Blob,
  );
  await saveProfileBlob(
    database,
    'profiles/profile-1',
    new NodeBlob([new Uint8Array([4, 5, 6])]) as unknown as Blob,
  );
  const job = await loadProfessionalRenderJob(database, buildRenderPlan(project));
  expect(job.assets).toEqual([{ id: 'asset-1', bytes: new Uint8Array([1, 2, 3]) }]);
  expect(job.profiles).toEqual([{ id: 'profile-1', bytes: new Uint8Array([4, 5, 6]) }]);
  expect(JSON.stringify(job.plan)).not.toContain('blob:');
});

test('fails before worker startup when a required original is absent', async () => {
  const database = await openTestDatabase();
  await expect(loadProfessionalRenderJob(database, buildRenderPlan(makeProject()))).rejects.toThrow(
    '原始图片 asset-1',
  );
});
