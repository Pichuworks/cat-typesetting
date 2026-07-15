import { sha256 } from 'hash-wasm';
import { strFromU8, strToU8, unzip, zip, type Unzipped, type Zippable } from 'fflate';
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
import { inspectProjectPackageZip } from './package-security';

export interface ProjectPackageResourceReader {
  loadAsset(blobKey: string): Promise<Blob | undefined>;
  loadProfile(blobKey: string): Promise<Blob | undefined>;
  loadPreview(assetId: string): Promise<Blob | undefined>;
}

export interface ImportedProjectPackage {
  project: ProjectDocument;
  manifest: ProjectPackageManifest;
  assets: ReadonlyArray<{ blobKey: string; blob: Blob }>;
  profiles: ReadonlyArray<{ blobKey: string; blob: Blob }>;
  previews: ReadonlyArray<{ blobKey: string; blob: Blob }>;
}

const digest = (bytes: Uint8Array) => sha256(bytes);
const copyBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

type WithoutIntegrity<T> = T extends unknown ? Omit<T, 'byteLength' | 'sha256'> : never;
type PackageEntryInput = WithoutIntegrity<PackageEntry>;

const makeEntry = async (entry: PackageEntryInput, bytes: Uint8Array): Promise<PackageEntry> =>
  PackageEntrySchema.parse({
    ...entry,
    byteLength: bytes.byteLength,
    sha256: await digest(bytes),
  });

const readRequiredBlob = async (blob: Blob | undefined, label: string) => {
  if (blob === undefined) throw new Error(`工程包缺少本地资源：${label}`);
  return new Uint8Array(await blob.arrayBuffer());
};

const zipFiles = (files: Zippable) =>
  new Promise<Uint8Array>((resolve, reject) => {
    zip(files, { level: 6 }, (error, data) => {
      if (error !== null) reject(error);
      else resolve(data);
    });
  });

const unzipArchive = (bytes: Uint8Array) =>
  new Promise<Unzipped>((resolve, reject) => {
    unzip(bytes, (error, data) => {
      if (error !== null) reject(error);
      else resolve(data);
    });
  });

/** Create a complete in-memory package with byte-identical originals and ICC profiles. */
export async function exportProjectPackage(
  input: ProjectDocument,
  resources: ProjectPackageResourceReader,
  options: { now?: Date; applicationVersion?: string } = {},
): Promise<Blob> {
  const project = ProjectDocumentSchema.parse(input);
  const files: Zippable = {};
  const entries: PackageEntry[] = [];
  const projectBytes = strToU8(JSON.stringify(project, null, 2));
  files['project.json'] = projectBytes;
  entries.push(
    await makeEntry(
      { kind: 'project', path: 'project.json', mimeType: 'application/json' },
      projectBytes,
    ),
  );

  for (const [index, asset] of project.assets.entries()) {
    if (asset.relinkState !== 'linked') throw new Error(`资源需要重新链接：${asset.name}`);
    const bytes = await readRequiredBlob(await resources.loadAsset(asset.blobKey), asset.name);
    const path = `assets/${String(index).padStart(4, '0')}.bin`;
    files[path] = bytes;
    entries.push(
      await makeEntry(
        {
          kind: 'asset',
          resourceId: asset.id,
          blobKey: asset.blobKey,
          path,
          mimeType: asset.mimeType,
        },
        bytes,
      ),
    );
    const preview = await resources.loadPreview(asset.id);
    if (preview !== undefined) {
      const previewBytes = new Uint8Array(await preview.arrayBuffer());
      const previewPath = `previews/${String(index).padStart(4, '0')}.webp`;
      files[previewPath] = previewBytes;
      entries.push(
        await makeEntry(
          {
            kind: 'preview',
            resourceId: asset.id,
            blobKey: `preview:${asset.id}`,
            path: previewPath,
            mimeType: preview.type || 'image/webp',
          },
          previewBytes,
        ),
      );
    }
  }

  for (const [index, profile] of project.profiles.entries()) {
    if (profile.relinkState !== 'linked') throw new Error(`ICC 需要重新链接：${profile.name}`);
    const bytes = await readRequiredBlob(
      await resources.loadProfile(profile.blobKey),
      profile.name,
    );
    const path = `profiles/${String(index).padStart(4, '0')}.icc`;
    files[path] = bytes;
    const entry = await makeEntry(
      {
        kind: 'profile',
        resourceId: profile.id,
        blobKey: profile.blobKey,
        path,
        mimeType: 'application/vnd.iccprofile',
      },
      bytes,
    );
    if (entry.sha256 !== profile.sha256 || entry.byteLength !== profile.byteLength) {
      throw new Error(`ICC 本地字节与项目摘要不一致：${profile.name}`);
    }
    entries.push(entry);
  }

  const manifest = ProjectPackageManifestSchema.parse({
    format: PROJECT_PACKAGE_FORMAT,
    version: PROJECT_PACKAGE_VERSION,
    applicationVersion: options.applicationVersion ?? '0.0.0',
    createdAt: (options.now ?? new Date()).toISOString(),
    entries,
  });
  files['manifest.json'] = strToU8(JSON.stringify(manifest, null, 2));
  const zipped = await zipFiles(files);
  return new Blob([copyBuffer(zipped)], { type: 'application/zip' });
}

const parseJson = (bytes: Uint8Array, label: string): unknown => {
  try {
    return JSON.parse(strFromU8(bytes)) as unknown;
  } catch {
    throw new Error(`${label} 不是有效 JSON`);
  }
};

const requireFile = (files: Readonly<Record<string, Uint8Array>>, path: string) => {
  const bytes = files[path];
  if (bytes === undefined) throw new Error(`工程包缺少条目：${path}`);
  return bytes;
};

/** Fully validate a package in memory without mutating IndexedDB or current project state. */
export async function importProjectPackage(blob: Blob): Promise<ImportedProjectPackage> {
  const archiveBytes = new Uint8Array(await blob.arrayBuffer());
  const directory = inspectProjectPackageZip(archiveBytes);
  const files = await unzipArchive(archiveBytes);
  if (Object.keys(files).length !== directory.length) throw new Error('ZIP 解压条目数不一致');
  const manifest = ProjectPackageManifestSchema.parse(
    parseJson(requireFile(files, 'manifest.json'), 'manifest.json'),
  );
  const declaredPaths = new Set(['manifest.json', ...manifest.entries.map((entry) => entry.path)]);
  const actualPaths = Object.keys(files);
  if (
    declaredPaths.size !== actualPaths.length ||
    actualPaths.some((path) => !declaredPaths.has(path))
  ) {
    throw new Error('工程包包含未声明或缺失条目');
  }

  for (const entry of manifest.entries) {
    const bytes = requireFile(files, entry.path);
    if (bytes.byteLength !== entry.byteLength) throw new Error(`工程包长度校验失败：${entry.path}`);
    if ((await digest(bytes)) !== entry.sha256)
      throw new Error(`工程包摘要校验失败：${entry.path}`);
  }
  const projectEntry = manifest.entries.find((entry) => entry.kind === 'project')!;
  if (projectEntry.path !== 'project.json' || projectEntry.mimeType !== 'application/json') {
    throw new Error('工程包 project.json 映射无效');
  }
  const project = ProjectDocumentSchema.parse(
    parseJson(requireFile(files, projectEntry.path), 'project.json'),
  );

  const assets = project.assets.map((asset) => {
    if (asset.relinkState !== 'linked') throw new Error(`完整工程包不能包含缺失资源：${asset.id}`);
    const entry = manifest.entries.find(
      (candidate) => candidate.kind === 'asset' && candidate.resourceId === asset.id,
    );
    if (
      entry?.kind !== 'asset' ||
      entry.blobKey !== asset.blobKey ||
      entry.mimeType !== asset.mimeType
    ) {
      throw new Error(`工程包资源映射无效：${asset.id}`);
    }
    return {
      blobKey: asset.blobKey,
      blob: new Blob([copyBuffer(requireFile(files, entry.path))], { type: entry.mimeType }),
    };
  });
  const profiles = project.profiles.map((profile) => {
    if (profile.relinkState !== 'linked')
      throw new Error(`完整工程包不能包含缺失 ICC：${profile.id}`);
    const entry = manifest.entries.find(
      (candidate) => candidate.kind === 'profile' && candidate.resourceId === profile.id,
    );
    if (
      entry?.kind !== 'profile' ||
      entry.blobKey !== profile.blobKey ||
      entry.sha256 !== profile.sha256
    ) {
      throw new Error(`工程包 ICC 映射无效：${profile.id}`);
    }
    return {
      blobKey: profile.blobKey,
      blob: new Blob([copyBuffer(requireFile(files, entry.path))], { type: entry.mimeType }),
    };
  });
  const previews = manifest.entries
    .filter(
      (entry): entry is Extract<PackageEntry, { kind: 'preview' }> => entry.kind === 'preview',
    )
    .map((entry) => {
      if (!project.assets.some((asset) => asset.id === entry.resourceId)) {
        throw new Error(`工程包预览引用未知资源：${entry.resourceId}`);
      }
      if (entry.blobKey !== `preview:${entry.resourceId}` || entry.mimeType !== 'image/webp') {
        throw new Error(`工程包预览映射无效：${entry.resourceId}`);
      }
      return {
        blobKey: entry.blobKey,
        blob: new Blob([copyBuffer(requireFile(files, entry.path))], { type: entry.mimeType }),
      };
    });
  const expectedResourceEntries = 1 + assets.length + profiles.length + previews.length;
  if (manifest.entries.length !== expectedResourceEntries)
    throw new Error('工程包资源清单存在重复映射');
  return { project, manifest, assets, profiles, previews };
}
