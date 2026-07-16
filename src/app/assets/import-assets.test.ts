import { expect, test, vi } from 'vitest';
import type { RasterInspection } from './preview.types';
import { importAsset } from './import-assets';
import { RuntimeAssetRegistry } from './runtime-registry';

const minimalTiffFile = () =>
  new File([new Uint8Array([0x49, 0x49, 42, 0, 8, 0, 0, 0, 0, 0])], 'photo.tif', {
    type: 'application/octet-stream',
  });

const inspection = (): RasterInspection => ({
  widthPx: 2400,
  heightPx: 3600,
  bands: 3,
  bitsPerSample: 16,
  colorModel: 'rgb',
  embeddedPpiX: 600,
  embeddedPpiY: 600,
  previewWebp: new Uint8Array([1, 2, 3]),
});

test('stores the original before returning a validated TIFF asset without object URL', async () => {
  const calls: string[] = [];
  const repositories = {
    saveOriginal: vi.fn(() => {
      calls.push('original');
      return Promise.resolve();
    }),
    removeOriginal: vi.fn(() => Promise.resolve()),
    savePreview: vi.fn(() => {
      calls.push('preview');
      return Promise.resolve();
    }),
    removePreview: vi.fn(() => Promise.resolve()),
    saveProfile: vi.fn(() => Promise.resolve()),
  };
  const registry = new RuntimeAssetRegistry({
    createObjectURL: () => 'blob:preview',
    revokeObjectURL: vi.fn(),
  });
  const result = await importAsset(minimalTiffFile(), {
    repositories,
    runtimeRegistry: registry,
    inspect: () => {
      calls.push('inspect');
      return Promise.resolve(inspection());
    },
    digest: () => Promise.resolve('a'.repeat(64)),
    createId: () => 'fixed',
  });
  expect(calls).toEqual(['original', 'inspect', 'preview']);
  expect(result.asset).toMatchObject({
    id: 'asset-fixed',
    mimeType: 'image/tiff',
    widthPx: 2400,
    heightPx: 3600,
    bitsPerSample: 16,
    blobKey: `asset:asset-fixed:${'a'.repeat(64)}`,
  });
  expect('objectUrl' in result.asset).toBe(false);
  expect(result.runtime.objectUrl).toBe('blob:preview');
});

test('rolls back the original when decoding fails', async () => {
  const repositories = {
    saveOriginal: vi.fn(() => Promise.resolve()),
    removeOriginal: vi.fn(() => Promise.resolve()),
    savePreview: vi.fn(() => Promise.resolve()),
    removePreview: vi.fn(() => Promise.resolve()),
    saveProfile: vi.fn(() => Promise.resolve()),
  };
  await expect(
    importAsset(minimalTiffFile(), {
      repositories,
      runtimeRegistry: new RuntimeAssetRegistry({
        createObjectURL: () => 'blob:preview',
        revokeObjectURL: vi.fn(),
      }),
      inspect: () => Promise.reject(new Error('decode failed')),
      digest: () => Promise.resolve('b'.repeat(64)),
    }),
  ).rejects.toThrow('decode failed');
  expect(repositories.removeOriginal).toHaveBeenCalledWith(
    expect.stringMatching(new RegExp(`^asset:asset-.+:${'b'.repeat(64)}$`)),
  );
  expect(repositories.removePreview).toHaveBeenCalledWith(
    expect.stringMatching(/^preview:asset-.+$/),
  );
  expect(repositories.savePreview).not.toHaveBeenCalled();
});

test('reuses an explicit stable asset id when relinking', async () => {
  const repositories = {
    saveOriginal: vi.fn(() => Promise.resolve()),
    removeOriginal: vi.fn(() => Promise.resolve()),
    savePreview: vi.fn(() => Promise.resolve()),
    removePreview: vi.fn(() => Promise.resolve()),
    saveProfile: vi.fn(() => Promise.resolve()),
  };
  const result = await importAsset(
    minimalTiffFile(),
    {
      repositories,
      runtimeRegistry: new RuntimeAssetRegistry({
        createObjectURL: () => 'blob:relinked-preview',
        revokeObjectURL: vi.fn(),
      }),
      inspect: () => Promise.resolve(inspection()),
      digest: () => Promise.resolve('c'.repeat(64)),
    },
    undefined,
    'asset-existing',
  );

  expect(result.asset.id).toBe('asset-existing');
  expect(result.asset.blobKey).toBe(`asset:asset-existing:${'c'.repeat(64)}`);
  expect(repositories.savePreview).toHaveBeenCalledWith('preview:asset-existing', expect.any(Blob));
});
