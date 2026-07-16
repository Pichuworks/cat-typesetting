import { useCallback, useEffect, useRef, useState } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  bindProjectAutosaveToPageLifecycle,
  createProjectAutosave,
  type PersistenceError,
} from '@/persistence/autosave';
import { openStudioDatabase, type StudioDatabase } from '@/persistence/database';
import { removeProfileBlob, saveProfileBlob } from '@/persistence/blob-repository';
import {
  loadCurrentProject,
  resolveProjectResources,
  saveCurrentProject,
} from '@/persistence/project-repository';
import { strings } from './i18n';
import {
  createDatabasePackageResourceReader,
  installProjectPackage,
} from '@/persistence/package-repository';
import type { ProjectDocument } from '@/domain/project';
import type { ProjectPackageExportResult } from '@/persistence/project-package-export.types';
import { createDatabaseAssetImportRepositories, importAsset } from './assets/import-assets';
import { restoreRuntimeAssetPreviews } from './assets/restore-previews';
import { RuntimeAssetRegistry, type RuntimeAssetPreview } from './assets/runtime-registry';
import type { ProjectStoreState } from './store/project-store';

export interface StudioRuntimeState {
  lifecycle: 'disabled' | 'initializing' | 'ready' | 'error';
  previews: Readonly<Record<string, RuntimeAssetPreview>>;
  importing: { completed: number; total: number; fileName: string } | undefined;
  message: string | undefined;
  packageMessage: string | undefined;
  importFiles: (files: readonly File[]) => Promise<void>;
  relinkAsset: (assetId: string, file: File) => Promise<void>;
  relinkProfile: (profileId: string, file: File) => Promise<void>;
  relinkingProfileId: string | undefined;
  importProfile: (file: File) => Promise<void>;
  profileImporting: boolean;
  cancelProfileImport: () => void;
  cancelImport: () => void;
  packageBusy: boolean;
  packageCancellable: boolean;
  cancelPackage: () => void;
  createPackage: (project: ProjectDocument) => Promise<ProjectPackageExportResult | undefined>;
  createProjectJson: (project: ProjectDocument) => Promise<Blob | undefined>;
  openProjectFile: (file: File) => Promise<void>;
  clearRuntimeResources: () => void;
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
  const [relinkingProfileId, setRelinkingProfileId] = useState<string>();
  const [profileImporting, setProfileImporting] = useState(false);
  const [message, setMessage] = useState<string>();
  const [packageMessage, setPackageMessage] = useState<string>();
  const [packageBusy, setPackageBusy] = useState(false);
  const [packageCancellable, setPackageCancellable] = useState(false);
  const [registry] = useState(() => new RuntimeAssetRegistry());
  const importController = useRef<AbortController | undefined>(undefined);
  const profileController = useRef<AbortController | undefined>(undefined);
  const packageController = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let openedDatabase: StudioDatabase | undefined;
    let unsubscribe: (() => void) | undefined;
    let unbindAutosaveLifecycle: (() => void) | undefined;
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
        unbindAutosaveLifecycle = bindProjectAutosaveToPageLifecycle(autosave);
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
      unbindAutosaveLifecycle?.();
      importController.current?.abort();
      profileController.current?.abort();
      packageController.current?.abort();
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

  const relinkAsset = useCallback(
    async (assetId: string, file: File) => {
      if (database === undefined) return;
      const existing = projectStore.getState().project.assets.find((asset) => asset.id === assetId);
      if (existing === undefined || existing.relinkState !== 'missing') {
        setMessage(strings.assets.relinkUnavailable);
        return;
      }
      const controller = new AbortController();
      importController.current?.abort();
      importController.current = controller;
      setMessage(undefined);
      setImporting({ completed: 0, total: 1, fileName: file.name });
      const dependencies = {
        repositories: createDatabaseAssetImportRepositories(database),
        runtimeRegistry: registry,
      };
      try {
        const imported = await importAsset(file, dependencies, controller.signal, assetId);
        try {
          projectStore.getState().replaceAsset(imported.asset, imported.profile);
        } catch (error) {
          registry.release(assetId);
          const cleanup = [dependencies.repositories.removePreview(imported.previewKey)];
          if (imported.asset.relinkState === 'linked') {
            cleanup.push(dependencies.repositories.removeOriginal(imported.asset.blobKey));
          }
          await Promise.allSettled(cleanup);
          throw error;
        }
        setPreviews((current) => ({ ...current, [assetId]: imported.runtime }));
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

  const relinkProfile = useCallback(
    async (profileId: string, file: File) => {
      if (database === undefined) return;
      const existing = projectStore
        .getState()
        .project.profiles.find((profile) => profile.id === profileId);
      if (existing === undefined || existing.relinkState !== 'missing') {
        setMessage(strings.profiles.relinkUnavailable);
        return;
      }
      setRelinkingProfileId(profileId);
      setMessage(undefined);
      const fallbackKey = existing.blobKey ?? `profile:${existing.sha256}`;
      let alreadyStored = false;
      try {
        alreadyStored = (await database.getKey('profiles', fallbackKey)) !== undefined;
        const { relinkIccProfile } = await import('./color/relink-icc-profile');
        const profile = await relinkIccProfile(file, existing, {
          saveProfile: (key, blob) => saveProfileBlob(database, key, blob),
        });
        try {
          projectStore.getState().replaceProfile(profile);
        } catch (error) {
          if (!alreadyStored) await removeProfileBlob(database, profile.blobKey);
          throw error;
        }
        setMessage(strings.profiles.relinked(profile.name));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : String(error));
      } finally {
        setRelinkingProfileId(undefined);
      }
    },
    [database, projectStore],
  );

  const importProfile = useCallback(
    async (file: File) => {
      if (database === undefined) return;
      const controller = new AbortController();
      profileController.current?.abort();
      profileController.current = controller;
      setProfileImporting(true);
      setMessage(strings.profiles.validating(file.name));
      try {
        const { prepareIccProfile } = await import('./color/import-icc-profile');
        const prepared = await prepareIccProfile(file, controller.signal);
        const existing = projectStore
          .getState()
          .project.profiles.find((profile) => profile.sha256 === prepared.profile.sha256);
        if (existing?.relinkState === 'linked') {
          setMessage(strings.profiles.alreadyImported(existing.name));
          return;
        }
        const alreadyStored =
          (await database.getKey('profiles', prepared.profile.blobKey)) !== undefined;
        await saveProfileBlob(database, prepared.profile.blobKey, prepared.blob);
        try {
          projectStore.getState().addProfile(prepared.profile);
        } catch (error) {
          if (!alreadyStored) await removeProfileBlob(database, prepared.profile.blobKey);
          throw error;
        }
        setMessage(strings.profiles.imported(prepared.profile.name));
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage(error instanceof Error ? error.message : String(error));
        }
      } finally {
        if (profileController.current === controller) {
          profileController.current = undefined;
          setProfileImporting(false);
        }
      }
    },
    [database, projectStore],
  );

  const createPackage = useCallback(
    async (project: ProjectDocument) => {
      if (database === undefined) return undefined;
      const controller = new AbortController();
      packageController.current?.abort();
      packageController.current = controller;
      setPackageBusy(true);
      setPackageCancellable(true);
      setPackageMessage(strings.package.creating);
      try {
        const { exportProjectPackageFile } =
          await import('@/persistence/project-package-export-client');
        const result = await exportProjectPackageFile(
          project,
          createDatabasePackageResourceReader(database),
          { signal: controller.signal },
        );
        setPackageMessage(
          result.storage === 'opfs' ? strings.package.createdOpfs : strings.package.createdMemory,
        );
        return result;
      } catch (error) {
        setPackageMessage(
          controller.signal.aborted
            ? strings.package.cancelled
            : error instanceof Error
              ? error.message
              : String(error),
        );
        return undefined;
      } finally {
        if (packageController.current === controller) {
          packageController.current = undefined;
          setPackageCancellable(false);
          setPackageBusy(false);
        }
      }
    },
    [database],
  );

  const createProjectJson = useCallback(async (project: ProjectDocument) => {
    setPackageBusy(true);
    setPackageMessage(strings.projectJson.creating);
    try {
      const { exportLightweightProject } = await import('@/persistence/project-json');
      const blob = exportLightweightProject(project);
      setPackageMessage(strings.projectJson.created);
      return blob;
    } catch (error) {
      setPackageMessage(error instanceof Error ? error.message : String(error));
      return undefined;
    } finally {
      setPackageBusy(false);
    }
  }, []);

  const openProjectFile = useCallback(
    async (file: File) => {
      if (database === undefined) return;
      setPackageBusy(true);
      const lightweight = file.name.toLowerCase().endsWith('.json');
      setPackageMessage(lightweight ? strings.projectJson.opening : strings.package.opening);
      try {
        let project: ProjectDocument;
        if (lightweight) {
          const { importLightweightProject } = await import('@/persistence/project-json');
          const imported = await importLightweightProject(file);
          const resolved = await resolveProjectResources(database, imported.project);
          project = resolved.project;
          await saveCurrentProject(database, project);
          setPackageMessage(
            strings.projectJson.opened(
              resolved.missingAssetIds.length,
              resolved.missingProfileIds.length,
            ),
          );
        } else {
          const { importProjectPackage } = await import('@/persistence/project-package');
          const imported = await importProjectPackage(file);
          await installProjectPackage(database, imported);
          project = imported.project;
          setPackageMessage(strings.package.opened);
        }
        registry.clear();
        projectStore.getState().replaceProject(project);
        const restored = await restoreRuntimeAssetPreviews(database, project, registry);
        setPreviews(restored);
      } catch (error) {
        setPackageMessage(error instanceof Error ? error.message : String(error));
      } finally {
        setPackageBusy(false);
      }
    },
    [database, projectStore, registry],
  );

  return {
    lifecycle,
    previews,
    importing,
    message,
    packageMessage,
    importFiles,
    relinkAsset,
    relinkProfile,
    relinkingProfileId,
    importProfile,
    profileImporting,
    cancelProfileImport: () => profileController.current?.abort(),
    cancelImport: () => importController.current?.abort(),
    packageBusy,
    packageCancellable,
    cancelPackage: () => packageController.current?.abort(),
    createPackage,
    createProjectJson,
    openProjectFile,
    clearRuntimeResources: () => {
      registry.clear();
      setPreviews({});
    },
  };
}
