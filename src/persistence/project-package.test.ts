import { sha256 } from 'hash-wasm';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
import { APPLICATION_VERSION } from '../version';
import { deleteStudioDatabase, openStudioDatabase } from './database';
import { installProjectPackage } from './package-repository';
import { loadCurrentProject } from './project-repository';
import {
  exportProjectPackage,
  importProjectPackage,
  type ProjectPackageResourceReader,
} from './project-package';
import { writeProjectPackageStream } from './project-package-stream';

const bytes = (value: string) => strToU8(value);
const blobText = async (blob: Blob) => new TextDecoder().decode(await blob.arrayBuffer());

const fixture = async () => {
  const project = makeProject();
  const assetBytes = bytes('byte-identical-original-tiff');
  const profileBytes = bytes('byte-identical-rgb-profile');
  const previewBytes = bytes('preview-webp');
  project.profiles[0] = {
    ...project.profiles[0]!,
    sha256: await sha256(profileBytes),
    byteLength: profileBytes.byteLength,
  };
  const resources: ProjectPackageResourceReader = {
    loadAsset: () => Promise.resolve(new Blob([assetBytes], { type: 'image/tiff' })),
    loadProfile: () =>
      Promise.resolve(new Blob([profileBytes], { type: 'application/vnd.iccprofile' })),
    loadPreview: () => Promise.resolve(new Blob([previewBytes], { type: 'image/webp' })),
  };
  return { project, resources, assetBytes, profileBytes, previewBytes };
};

test('reopens a complete package with byte-identical assets, ICC and preview', async () => {
  const input = await fixture();
  const packageBlob = await exportProjectPackage(input.project, input.resources, {
    now: new Date('2026-07-15T12:00:00.000Z'),
    applicationVersion: 'test',
  });
  const reopened = await importProjectPackage(packageBlob);

  expect(reopened.project).toEqual(input.project);
  expect(reopened.manifest.createdAt).toBe('2026-07-15T12:00:00.000Z');
  expect(await blobText(reopened.assets[0]!.blob)).toBe(new TextDecoder().decode(input.assetBytes));
  expect(await blobText(reopened.profiles[0]!.blob)).toBe(
    new TextDecoder().decode(input.profileBytes),
  );
  expect(await blobText(reopened.previews[0]!.blob)).toBe(
    new TextDecoder().decode(input.previewBytes),
  );
});

test('streams every source resource without calling its arrayBuffer compatibility path', async () => {
  const input = await fixture();
  let streamStarts = 0;
  const streamed = async (source: Blob | undefined) => {
    if (source === undefined) throw new Error('streaming fixture resource is missing');
    const sourceBytes = new Uint8Array(await source.arrayBuffer());
    const blob = new Blob([sourceBytes], { type: source.type });
    Object.defineProperty(blob, 'stream', {
      value: () => {
        streamStarts += 1;
        return new ReadableStream<Uint8Array>({
          start(controller) {
            const middle = Math.ceil(sourceBytes.byteLength / 2);
            controller.enqueue(sourceBytes.slice(0, middle));
            controller.enqueue(sourceBytes.slice(middle));
            controller.close();
          },
        });
      },
    });
    Object.defineProperty(blob, 'arrayBuffer', {
      value: () => Promise.reject(new Error('source arrayBuffer must not be called')),
    });
    return blob;
  };
  const asset = await streamed(await input.resources.loadAsset('asset:asset-1'));
  const profile = await streamed(await input.resources.loadProfile('profile:profile-1'));
  const preview = await streamed(await input.resources.loadPreview('asset-1'));
  const chunks: ArrayBuffer[] = [];
  const result = await writeProjectPackageStream(
    input.project,
    {
      loadAsset: () => Promise.resolve(asset),
      loadProfile: () => Promise.resolve(profile),
      loadPreview: () => Promise.resolve(preview),
    },
    { write: (chunk) => chunks.push(Uint8Array.from(chunk).buffer) },
    { now: new Date('2026-07-15T12:00:00.000Z') },
  );

  expect(streamStarts).toBe(3);
  expect(result.byteLength).toBe(chunks.reduce((total, chunk) => total + chunk.byteLength, 0));
  const reopened = await importProjectPackage(new Blob(chunks, { type: 'application/zip' }));
  expect(reopened.project).toEqual(input.project);
  expect(reopened.manifest.applicationVersion).toBe(APPLICATION_VERSION);
});

test('cancels package streaming between source chunks without finalizing the ZIP', async () => {
  const input = await fixture();
  const controller = new AbortController();
  const source = new Blob([new Uint8Array(1024).fill(0x5a)], { type: 'image/tiff' });
  Object.defineProperty(source, 'stream', {
    value: () =>
      new ReadableStream<Uint8Array>({
        start(streamController) {
          streamController.enqueue(new Uint8Array(512).fill(0x5a));
          controller.abort();
          streamController.enqueue(new Uint8Array(512).fill(0x5a));
          streamController.close();
        },
      }),
  });
  await expect(
    writeProjectPackageStream(
      input.project,
      {
        ...input.resources,
        loadAsset: () => Promise.resolve(source),
      },
      { write: () => undefined },
      { signal: controller.signal },
    ),
  ).rejects.toMatchObject({ name: 'AbortError' });
});

test('rejects a package whose declared asset digest no longer matches', async () => {
  const input = await fixture();
  const packageBlob = await exportProjectPackage(input.project, input.resources);
  const files = unzipSync(new Uint8Array(await packageBlob.arrayBuffer()));
  files['assets/0000.bin'] = new Uint8Array(input.assetBytes.byteLength).fill(0x78);
  const tampered = new Blob([zipSync(files)], { type: 'application/zip' });

  await expect(importProjectPackage(tampered)).rejects.toThrow(/摘要校验失败/);
});

test('rejects traversal paths before archive extraction', async () => {
  const malicious = new Blob(
    [
      zipSync({
        '../outside.txt': bytes('no'),
        'manifest.json': bytes('{}'),
      }),
    ],
    { type: 'application/zip' },
  );
  await expect(importProjectPackage(malicious)).rejects.toThrow(/不安全路径/);
});

test('refuses to export stale ICC digest metadata', async () => {
  const input = await fixture();
  input.project.profiles[0] = { ...input.project.profiles[0]!, sha256: '0'.repeat(64) };
  await expect(exportProjectPackage(input.project, input.resources)).rejects.toThrow(
    /ICC 本地字节与项目摘要不一致/,
  );
});

test('atomically installs a validated package into IndexedDB', async () => {
  const input = await fixture();
  const packageBlob = await exportProjectPackage(input.project, input.resources);
  const imported = await importProjectPackage(packageBlob);
  const databaseName = `package-install-${crypto.randomUUID()}`;
  const database = await openStudioDatabase(databaseName);
  try {
    await installProjectPackage(database, imported);
    expect((await loadCurrentProject(database))?.project).toEqual(input.project);
    expect(await database.getKey('assets', input.project.assets[0]!.blobKey!)).toBe(
      input.project.assets[0]!.blobKey,
    );
    expect(await database.getKey('profiles', input.project.profiles[0]!.blobKey!)).toBe(
      input.project.profiles[0]!.blobKey,
    );
  } finally {
    database.close();
    await deleteStudioDatabase(databaseName);
  }
});
