import { createSHA256 } from 'hash-wasm';
import { strToU8, Zip, ZipDeflate } from 'fflate';
import { APPLICATION_VERSION } from '../version';
import type { ProjectDocument } from '@/domain/project';
import { ProjectDocumentSchema } from '@/domain/project';
import {
  PROJECT_PACKAGE_FORMAT,
  PROJECT_PACKAGE_VERSION,
  PackageEntrySchema,
  ProjectPackageManifestSchema,
  type PackageEntry,
  type ProjectPackageManifest,
} from './package-schema';

export interface ProjectPackageResourceReader {
  loadAsset(blobKey: string): Promise<Blob | undefined>;
  loadProfile(blobKey: string): Promise<Blob | undefined>;
  loadPreview(assetId: string): Promise<Blob | undefined>;
}

export interface ProjectPackageOutputSink {
  write(chunk: Uint8Array): void;
}

export interface ProjectPackageStreamResult {
  manifest: ProjectPackageManifest;
  byteLength: number;
}

export interface ProjectPackageStreamOptions {
  now?: Date;
  applicationVersion?: string;
  signal?: AbortSignal;
  isCancelled?: () => boolean;
}

type WithoutIntegrity<T> = T extends unknown ? Omit<T, 'byteLength' | 'sha256'> : never;
type PackageEntryInput = WithoutIntegrity<PackageEntry>;

const readRequiredBlob = (blob: Blob | undefined, label: string) => {
  if (blob === undefined) throw new Error(`工程包缺少本地资源：${label}`);
  return blob;
};

const makeEntry = (entry: PackageEntryInput, byteLength: number, sha256: string): PackageEntry =>
  PackageEntrySchema.parse({ ...entry, byteLength, sha256 });

const cancellationError = () => new DOMException('工程包创建已取消', 'AbortError');

const assertNotCancelled = (options: ProjectPackageStreamOptions) => {
  if (options.signal?.aborted === true || options.isCancelled?.() === true) {
    throw cancellationError();
  }
};

const blobChunks = async function* (
  blob: Blob,
  options: ProjectPackageStreamOptions,
): AsyncGenerator<Uint8Array> {
  assertNotCancelled(options);
  const stream = (
    blob as Blob & {
      stream?: () => ReadableStream<Uint8Array>;
    }
  ).stream;
  if (typeof stream !== 'function') {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    assertNotCancelled(options);
    yield bytes;
    return;
  }
  const reader = stream.call(blob).getReader();
  try {
    while (true) {
      assertNotCancelled(options);
      const { done, value } = await reader.read();
      assertNotCancelled(options);
      if (done) return;
      yield value;
    }
  } finally {
    reader.releaseLock();
  }
};

const streamEntry = async (
  zipArchive: Zip,
  blob: Blob,
  entry: PackageEntryInput,
  createdAt: Date,
  assertOutput: () => void,
  options: ProjectPackageStreamOptions,
) => {
  const hasher = await createSHA256();
  hasher.init();
  const zipEntry = new ZipDeflate(entry.path, { level: 6 });
  zipEntry.mtime = createdAt;
  zipArchive.add(zipEntry);
  let bytesRead = 0;
  for await (const chunk of blobChunks(blob, options)) {
    assertNotCancelled(options);
    hasher.update(chunk);
    bytesRead += chunk.byteLength;
    zipEntry.push(chunk);
    assertOutput();
  }
  assertNotCancelled(options);
  zipEntry.push(new Uint8Array(), true);
  assertOutput();
  if (bytesRead !== blob.size) {
    throw new Error(`工程包资源读取长度不一致：${entry.path}`);
  }
  return makeEntry(entry, bytesRead, hasher.digest('hex'));
};

const toError = (value: unknown) =>
  value instanceof Error ? value : new Error(typeof value === 'string' ? value : String(value));

/** Stream a complete package without retaining source resources or the encoded ZIP. */
export async function writeProjectPackageStream(
  input: ProjectDocument,
  resources: ProjectPackageResourceReader,
  sink: ProjectPackageOutputSink,
  options: ProjectPackageStreamOptions = {},
): Promise<ProjectPackageStreamResult> {
  assertNotCancelled(options);
  const project = ProjectDocumentSchema.parse(input);
  const createdAt = options.now ?? new Date();
  const entries: PackageEntry[] = [];
  let byteLength = 0;
  let outputError: unknown;
  let finalReceived = false;
  const zipArchive = new Zip((error, chunk, final) => {
    if (outputError !== undefined) return;
    if (error !== null) {
      outputError = error;
      return;
    }
    try {
      sink.write(chunk);
      byteLength += chunk.byteLength;
      finalReceived = final;
    } catch (sinkError) {
      outputError = sinkError;
    }
  });
  const assertOutput = () => {
    assertNotCancelled(options);
    if (outputError !== undefined) throw toError(outputError);
  };
  const add = async (blob: Blob, entry: PackageEntryInput) => {
    const completed = await streamEntry(zipArchive, blob, entry, createdAt, assertOutput, options);
    entries.push(completed);
    return completed;
  };

  try {
    const projectBlob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json',
    });
    await add(projectBlob, {
      kind: 'project',
      path: 'project.json',
      mimeType: 'application/json',
    });

    for (const [index, asset] of project.assets.entries()) {
      assertNotCancelled(options);
      if (asset.relinkState !== 'linked') throw new Error(`资源需要重新链接：${asset.name}`);
      const blob = readRequiredBlob(await resources.loadAsset(asset.blobKey), asset.name);
      await add(blob, {
        kind: 'asset',
        resourceId: asset.id,
        blobKey: asset.blobKey,
        path: `assets/${String(index).padStart(4, '0')}.bin`,
        mimeType: asset.mimeType,
      });
      const preview = await resources.loadPreview(asset.id);
      if (preview !== undefined) {
        await add(preview, {
          kind: 'preview',
          resourceId: asset.id,
          blobKey: `preview:${asset.id}`,
          path: `previews/${String(index).padStart(4, '0')}.webp`,
          mimeType: preview.type || 'image/webp',
        });
      }
    }

    for (const [index, profile] of project.profiles.entries()) {
      assertNotCancelled(options);
      if (profile.relinkState !== 'linked') throw new Error(`ICC 需要重新链接：${profile.name}`);
      const blob = readRequiredBlob(await resources.loadProfile(profile.blobKey), profile.name);
      const entry = await add(blob, {
        kind: 'profile',
        resourceId: profile.id,
        blobKey: profile.blobKey,
        path: `profiles/${String(index).padStart(4, '0')}.icc`,
        mimeType: 'application/vnd.iccprofile',
      });
      if (entry.sha256 !== profile.sha256 || entry.byteLength !== profile.byteLength) {
        throw new Error(`ICC 本地字节与项目摘要不一致：${profile.name}`);
      }
    }

    const manifest = ProjectPackageManifestSchema.parse({
      format: PROJECT_PACKAGE_FORMAT,
      version: PROJECT_PACKAGE_VERSION,
      applicationVersion: options.applicationVersion ?? APPLICATION_VERSION,
      createdAt: createdAt.toISOString(),
      entries,
    });
    const manifestBytes = strToU8(JSON.stringify(manifest, null, 2));
    const manifestEntry = new ZipDeflate('manifest.json', { level: 6 });
    manifestEntry.mtime = createdAt;
    zipArchive.add(manifestEntry);
    manifestEntry.push(manifestBytes, true);
    assertOutput();
    zipArchive.end();
    assertOutput();
    if (!finalReceived) throw new Error('工程包 ZIP 未完成中央目录写入');
    return { manifest, byteLength };
  } catch (error) {
    zipArchive.terminate();
    throw error;
  }
}
