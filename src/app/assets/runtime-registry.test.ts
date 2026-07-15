import { expect, test, vi } from 'vitest';
import { RuntimeAssetRegistry } from './runtime-registry';

test('revokes object URLs when assets are replaced, removed, or cleared', () => {
  const urls = {
    createObjectURL: vi.fn((blob: Blob) => `blob:test-${blob.size}-${Math.random()}`),
    revokeObjectURL: vi.fn(),
  };
  const registry = new RuntimeAssetRegistry(urls);
  const first = registry.register('asset-1', new Blob(['first']));
  const second = registry.register('asset-1', new Blob(['second']));
  expect(urls.revokeObjectURL).toHaveBeenCalledWith(first.objectUrl);
  expect(registry.get('asset-1')).toEqual(second);
  registry.register('asset-2', new Blob(['third']));
  registry.clear();
  expect(urls.revokeObjectURL).toHaveBeenCalledTimes(3);
  expect(registry.get('asset-1')).toBeUndefined();
});
