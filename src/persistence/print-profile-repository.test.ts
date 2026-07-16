/// <reference types="node" />
import 'fake-indexeddb/auto';
import { afterEach, expect, test } from 'vitest';
import { createDefaultProject } from '@/app/default-project';
import { getFactoryPrintProfile } from '@/presets';
import { deleteStudioDatabase, openStudioDatabase, type StudioDatabase } from './database';
import {
  listPrintProfiles,
  removePrintProfile,
  savePrintProfile,
} from './print-profile-repository';

const databaseNames: string[] = [];
const databases: StudioDatabase[] = [];

const openTestDatabase = async () => {
  const name = `print-profile-test-${crypto.randomUUID()}`;
  databaseNames.push(name);
  const database = await openStudioDatabase(name);
  databases.push(database);
  return database;
};

afterEach(async () => {
  databases.splice(0).forEach((database) => database.close());
  await Promise.all(databaseNames.splice(0).map((name) => deleteStudioDatabase(name)));
});

const createVersionOneDatabase = (name: string, project: ReturnType<typeof createDefaultProject>) =>
  new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onerror = () =>
      reject(new Error('Failed to open version-one test database', { cause: request.error }));
    request.onupgradeneeded = () => {
      for (const store of ['projects', 'assets', 'profiles', 'previews', 'staging', 'settings']) {
        request.result.createObjectStore(store);
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction('projects', 'readwrite');
      transaction.objectStore('projects').put(
        {
          id: 'current',
          project,
          savedAt: 1,
        },
        'current',
      );
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () =>
        reject(new Error('Failed to seed version-one test database', { cause: transaction.error }));
    };
  });

test('adds the print profile store without losing version-one project records', async () => {
  const name = `print-profile-migration-${crypto.randomUUID()}`;
  const legacyProject = createDefaultProject();
  databaseNames.push(name);
  await createVersionOneDatabase(name, legacyProject);

  const database = await openStudioDatabase(name);
  databases.push(database);
  expect(database.version).toBe(2);
  expect(database.objectStoreNames.contains('printProfiles')).toBe(true);
  expect((await database.get('projects', 'current'))?.project).toEqual(legacyProject);
});

test('creates the versioned printProfiles store and round trips measured profiles', async () => {
  const database = await openTestDatabase();
  expect(database.objectStoreNames.contains('printProfiles')).toBe(true);
  const measured = {
    ...getFactoryPrintProfile('epson-p708-a4-example'),
    id: 'my-measured-p708',
    name: 'My measured P708',
    source: 'measured' as const,
    exampleValueNotice: false,
    requiresMeasurement: false,
    calibration: { offsetX: 0.4, offsetY: -0.2, scaleX: 1.001, scaleY: 0.999 },
  };

  await savePrintProfile(database, measured);
  expect((await listPrintProfiles(database)).map((record) => record.profile)).toEqual([measured]);
  await removePrintProfile(database, measured.id);
  expect(await listPrintProfiles(database)).toEqual([]);
});

test('does not allow factory profiles to shadow the factory library', async () => {
  const database = await openTestDatabase();
  await expect(
    savePrintProfile(database, getFactoryPrintProfile('epson-p708-a4-example')),
  ).rejects.toThrow('Factory print profiles');
});

test('migrates and rewrites a legacy reusable profile whose quality box exceeds Printable', async () => {
  const database = await openTestDatabase();
  const legacy = {
    ...getFactoryPrintProfile('epson-p708-a4-example'),
    id: 'legacy-measured-p708',
    source: 'measured' as const,
    exampleValueNotice: false,
    requiresMeasurement: false,
    hardInsetsFeedRelativeMm: { leading: 5, trailing: 3, crossLeft: 3, crossRight: 3 },
    qualityInsetsFeedRelativeMm: { leading: 3, trailing: 3, crossLeft: 3, crossRight: 3 },
  };
  await database.put('printProfiles', { id: legacy.id, profile: legacy, savedAt: 1 }, legacy.id);

  const [record] = await listPrintProfiles(database);
  expect(record?.profile.qualityInsetsFeedRelativeMm?.leading).toBe(5);
  expect(
    (await database.get('printProfiles', legacy.id))?.profile.qualityInsetsFeedRelativeMm?.leading,
  ).toBe(5);
});
