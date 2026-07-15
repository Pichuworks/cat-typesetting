import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { createProjectAutosave, type PersistenceError } from '@/persistence/autosave';
import { openStudioDatabase, type StudioDatabase } from '@/persistence/database';
import { loadCurrentProject, saveCurrentProject } from '@/persistence/project-repository';
import { createDatabaseAssetImportRepositories, importAsset } from './assets/import-assets';
import { restoreRuntimeAssetPreviews } from './assets/restore-previews';
import { RuntimeAssetRegistry, type RuntimeAssetPreview } from './assets/runtime-registry';
import type { ProjectStoreState } from './store/project-store';

export interface StudioRuntimeState {
  lifecycle: 'disabled' | 'initializing' | 'ready' | 'error';
  previews: Readonly<Record<string, RuntimeAssetPreview>>;
  importing: { completed: number; total: number; fileName: string } | undefined;
  message: string | undefined;
  importFiles: (files: readonly File[]) => Promise<void>;
  cancelImport: () => void;
}

export function useStudioRuntime(
  projectStore: StoreApi<ProjectStoreState>,
  enabled = true,
): StudioRuntimeState {
  const [database, setDatabase] = useState<StudioDatabase>();
  const [lifecycle, setLifecycle] = useState<StudioRuntimeState['lifecycle']>(
    enabled ? 'initializing' : 'disabled',
  );
  const [previews, setPreviews] = useState<Record<string, RuntimeAssetPreview>>({});
  const [importing, setImporting] = useState<StudioRuntimeState['importing']>();
  const [message, setMessage] = useState<string>();
  const [registry] = useState(() => new RuntimeAssetRegistry());
  const importController = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let openedDatabase: StudioDatabase | undefined;
    let unsubscribe: (() => void) | undefined;
    let autosave: ReturnType<typeof createProjectAutosave> | undefined;
    const reportPersistenceError = (error: PersistenceError) => {
      if (active) setMessage(error.message);
    };

    void (async () => {
      try {
        openedDatabase = await openStudioDatabase();
        const restored = await loadCurrentProject(openedDatabase);
        if (!active) {
          openedDatabase.close();
          return;
        }
        if (restored !== undefined) projectStore.getState().replaceProject(restored.project);
        const project = projectStore.getState().project;
        const restoredPreviews = await restoreRuntimeAssetPreviews(
          openedDatabase,
          project,
          registry,
        );
        if (!active) {
          registry.clear();
          openedDatabase.close();
          return;
        }
        setPreviews(restoredPreviews);
        autosave = createProjectAutosave({
          save: (nextProject) => saveCurrentProject(openedDatabase!, nextProject),
          onError: reportPersistenceError,
        });
        unsubscribe = projectStore.subscribe((state, previous) => {
          if (state.project !== previous.project) autosave?.schedule(state.project);
        });
        setDatabase(openedDatabase);
        setLifecycle('ready');
      } catch (error) {
        if (active) {
          setLifecycle('error');
          setMessage(error instanceof Error ? error.message : String(error));
        }
      }
    })();

    return () => {
      active = false;
      unsubscribe?.();
      importController.current?.abort();
      registry.clear();
      if (autosave !== undefined) {
        void autosave
          .flush()
          .catch(() => undefined)
          .finally(() => openedDatabase?.close());
      } else {
        openedDatabase?.close();
      }
    };
  }, [enabled, projectStore, registry]);

  const importFiles = useCallback(
    async (files: readonly File[]) => {
      if (database === undefined || files.length === 0) return;
      const controller = new AbortController();
      importController.current?.abort();
      importController.current = controller;
      setMessage(undefined);
      const dependencies = {
        repositories: createDatabaseAssetImportRepositories(database),
        runtimeRegistry: registry,
      };
      try {
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index]!;
          setImporting({ completed: index, total: files.length, fileName: file.name });
          const imported = await importAsset(file, dependencies, controller.signal);
          projectStore.getState().addAsset(imported.asset, imported.profile);
          setPreviews((current) => ({ ...current, [imported.asset.id]: imported.runtime }));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage(error instanceof Error ? error.message : String(error));
        }
      } finally {
        if (importController.current === controller) importController.current = undefined;
        setImporting(undefined);
      }
    },
    [database, projectStore, registry],
  );

  return {
    lifecycle,
    previews,
    importing,
    message,
    importFiles,
    cancelImport: () => importController.current?.abort(),
  };
}
