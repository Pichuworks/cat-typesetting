import { deleteDB, openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ProjectDocument } from '@/domain/project';

export const STUDIO_DATABASE_VERSION = 1;

export interface StoredProjectRecord {
  id: string;
  project: ProjectDocument;
  savedAt: number;
}

interface StudioDatabaseSchema extends DBSchema {
  projects: {
    key: string;
    value: StoredProjectRecord;
  };
  assets: {
    key: string;
    value: Blob;
  };
  profiles: {
    key: string;
    value: Blob;
  };
  previews: {
    key: string;
    value: Blob;
  };
  staging: {
    key: string;
    value: Blob;
  };
  settings: {
    key: string;
    value: string;
  };
}

export type StudioDatabase = IDBPDatabase<StudioDatabaseSchema>;

/** Open the local, versioned browser database used by the static application. */
export const openStudioDatabase = (name = 'print-imposition-studio') =>
  openDB<StudioDatabaseSchema>(name, STUDIO_DATABASE_VERSION, {
    upgrade(database) {
      if (!database.objectStoreNames.contains('projects')) database.createObjectStore('projects');
      if (!database.objectStoreNames.contains('assets')) database.createObjectStore('assets');
      if (!database.objectStoreNames.contains('profiles')) database.createObjectStore('profiles');
      if (!database.objectStoreNames.contains('previews')) database.createObjectStore('previews');
      if (!database.objectStoreNames.contains('staging')) database.createObjectStore('staging');
      if (!database.objectStoreNames.contains('settings')) database.createObjectStore('settings');
    },
  });

export const deleteStudioDatabase = (name: string) => deleteDB(name);
