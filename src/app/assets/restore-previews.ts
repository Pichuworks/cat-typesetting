import type { ProjectDocument } from '@/domain/project';
import { loadPreviewBlob } from '@/persistence/blob-repository';
import type { StudioDatabase } from '@/persistence/database';
import { RuntimeAssetRegistry, type RuntimeAssetPreview } from './runtime-registry';

/** Restore runtime-only preview URLs from deterministic IndexedDB preview keys. */
export async function restoreRuntimeAssetPreviews(
  database: StudioDatabase,
  project: ProjectDocument,
  registry: RuntimeAssetRegistry,
): Promise<Record<string, RuntimeAssetPreview>> {
  const entries = await Promise.all(
    project.assets.map(async (asset) => {
      if (asset.relinkState === 'missing') return undefined;
      const preview = await loadPreviewBlob(database, `preview:${asset.id}`);
      return preview === undefined
        ? undefined
        : ([asset.id, registry.register(asset.id, preview)] as const);
    }),
  );
  return Object.fromEntries(entries.filter((entry) => entry !== undefined));
}
