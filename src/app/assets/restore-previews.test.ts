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
