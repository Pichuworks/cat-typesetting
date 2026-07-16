import { afterEach, expect, test, vi } from 'vitest';
import { makeProject } from '../../tests/builders';
import { savePreviewBlob } from '@/persistence/blob-repository';
import { deleteStudioDatabase, openStudioDatabase } from '@/persistence/database';
import { restoreRuntimeAssetPreviews } from './restore-previews';
import { RuntimeAssetRegistry } from './runtime-registry';

const databaseName = 'restore-runtime-previews-test';

afterEach(async () => deleteStudioDatabase(databaseName));

test('recreates preview URLs without adding them to the project model', async () => {
  const database = await openStudioDatabase(databaseName);
  const project = makeProject();
  const preview = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' });
  await savePreviewBlob(database, 'preview:asset-1', preview);
  const registry = new RuntimeAssetRegistry({
    createObjectURL: () => 'blob:restored-preview',
    revokeObjectURL: vi.fn(),
  });
  const restored = await restoreRuntimeAssetPreviews(database, project, registry);
  expect(restored['asset-1']?.objectUrl).toBe('blob:restored-preview');
  expect('objectUrl' in project.assets[0]!).toBe(false);
  database.close();
});

test('does not restore a stale preview for an explicitly missing original', async () => {
  const database = await openStudioDatabase(databaseName);
  const project = makeProject();
  project.assets[0] = { ...project.assets[0]!, relinkState: 'missing' };
  await savePreviewBlob(database, 'preview:asset-1', new Blob(['stale'], { type: 'image/webp' }));
  const createObjectURL = vi.fn(() => 'blob:stale-preview');
  const restored = await restoreRuntimeAssetPreviews(
    database,
    project,
    new RuntimeAssetRegistry({ createObjectURL, revokeObjectURL: vi.fn() }),
  );

  expect(restored).toEqual({});
  expect(createObjectURL).not.toHaveBeenCalled();
  database.close();
});
