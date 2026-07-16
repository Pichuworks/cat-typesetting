import { orientation } from 'exifr';
import type { AssetRecord, IccProfileResource } from '@/domain/project';
import { AssetRecordSchema, IccProfileResourceSchema } from '@/domain/project';
import type { StudioDatabase } from '@/persistence/database';
import {
  removeAssetBlob,
  removePreviewBlob,
  saveAssetBlob,
  savePreviewBlob,
  saveProfileBlob,
} from '@/persistence/blob-repository';
import type { RasterInspection } from './preview.types';
import { inspectRaster } from './preview-client';
import { RuntimeAssetRegistry, type RuntimeAssetPreview } from './runtime-registry';

export interface AssetImportRepositories {
  saveOriginal(key: string, blob: Blob): Promise<void>;
  removeOriginal(key: string): Promise<void>;
  savePreview(key: string, blob: Blob): Promise<void>;
  removePreview(key: string): Promise<void>;
  saveProfile(key: string, blob: Blob): Promise<void>;
}

export interface AssetImportDependencies {
  repositories: AssetImportRepositories;
  runtimeRegistry: RuntimeAssetRegistry;
  inspect?: (blob: Blob, signal?: AbortSignal) => Promise<RasterInspection>;
  digest?: (blob: Blob) => Promise<string>;
  createId?: () => string;
}

export interface ImportedAsset {
  asset: AssetRecord;
  profile?: IccProfileResource;
  previewKey: string;
  runtime: RuntimeAssetPreview;
  inspection: RasterInspection;
}

export const createDatabaseAssetImportRepositories = (
  database: StudioDatabase,
): AssetImportRepositories => ({
  saveOriginal: (key, blob) => saveAssetBlob(database, key, blob),
  removeOriginal: (key) => removeAssetBlob(database, key),
  savePreview: (key, blob) => savePreviewBlob(database, key, blob),
  removePreview: (key) => removePreviewBlob(database, key),
  saveProfile: (key, blob) => saveProfileBlob(database, key, blob),
});

const bytesToHex = (bytes: Uint8Array) =>
  [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('');

const copyToArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

const digestBlob = async (blob: Blob) => {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return bytesToHex(new Uint8Array(digest));
};

const detectMimeType = async (file: File) => {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (header[0] === 0xff && header[1] === 0xd8) return 'image/jpeg';
  if (header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47) {
    return 'image/png';
  }
  const byteOrder = String.fromCharCode(header[0] ?? 0, header[1] ?? 0);
  const tiffMagic =
    (byteOrder === 'II' && header[2] === 42 && header[3] === 0) ||
    (byteOrder === 'MM' && header[2] === 0 && header[3] === 42) ||
    (byteOrder === 'II' && header[2] === 43 && header[3] === 0) ||
    (byteOrder === 'MM' && header[2] === 0 && header[3] === 43);
  if (tiffMagic) return 'image/tiff';
  throw new Error('仅支持 JPEG、PNG 和 TIFF 输入文件');
};

const iccColorSpace = (profile: Uint8Array): IccProfileResource['colorSpace'] => {
  const signature = String.fromCharCode(...profile.slice(16, 20))
    .trim()
    .toUpperCase();
  if (signature === 'RGB') return 'rgb';
  if (signature === 'CMYK') return 'cmyk';
  if (signature === 'GRAY') return 'gray';
  throw new Error(`不支持的 ICC 色彩空间签名：${signature || 'unknown'}`);
};

/** Persist a local original first, then commit validated metadata and runtime preview. */
export async function importAsset(
  file: File,
  dependencies: AssetImportDependencies,
  signal?: AbortSignal,
  stableAssetId?: string,
): Promise<ImportedAsset> {
  const inspect = dependencies.inspect ?? inspectRaster;
  const digest = dependencies.digest ?? digestBlob;
  const createId = dependencies.createId ?? (() => crypto.randomUUID());
  if (signal?.aborted === true) throw new DOMException('资源导入已取消', 'AbortError');
  const mimeType = await detectMimeType(file);
  const assetId = stableAssetId ?? `asset-${createId()}`;
  const originalDigest = await digest(file);
  // Originals are asset-scoped: a failed duplicate import must not delete another asset's Blob.
  const blobKey = `asset:${assetId}:${originalDigest}`;
  const previewKey = `preview:${assetId}`;
  await dependencies.repositories.saveOriginal(blobKey, file);
  try {
    const [inspection, exifOrientation] = await Promise.all([
      inspect(file, signal),
      orientation(file).catch(() => undefined),
    ]);
    let profile: IccProfileResource | undefined;
    let iccProfileResourceId: string | undefined;
    if (inspection.iccProfile !== undefined) {
      const profileBlob = new Blob([copyToArrayBuffer(inspection.iccProfile)], {
        type: 'application/vnd.iccprofile',
      });
      const profileDigest = await digest(profileBlob);
      const profileId = `icc-${profileDigest.slice(0, 16)}`;
      const profileKey = `profile:${profileDigest}`;
      await dependencies.repositories.saveProfile(profileKey, profileBlob);
      profile = IccProfileResourceSchema.parse({
        id: profileId,
        name: `${file.name} / Embedded ICC`,
        sha256: profileDigest,
        byteLength: profileBlob.size,
        colorSpace: iccColorSpace(inspection.iccProfile),
        relinkState: 'linked',
        blobKey: profileKey,
      });
      iccProfileResourceId = profileId;
    }
    const asset = AssetRecordSchema.parse({
      id: assetId,
      name: file.name,
      mimeType,
      widthPx: inspection.widthPx,
      heightPx: inspection.heightPx,
      ...(exifOrientation !== undefined && { exifOrientation }),
      ...(inspection.embeddedPpiX !== undefined && {
        embeddedPpiX: inspection.embeddedPpiX,
      }),
      ...(inspection.embeddedPpiY !== undefined && {
        embeddedPpiY: inspection.embeddedPpiY,
      }),
      colorModel: inspection.colorModel,
      bitsPerSample: inspection.bitsPerSample,
      hasEmbeddedIcc: inspection.iccProfile !== undefined,
      ...(iccProfileResourceId !== undefined && { iccProfileResourceId }),
      relinkState: 'linked',
      blobKey,
    });
    const previewBlob = new Blob([copyToArrayBuffer(inspection.previewWebp)], {
      type: 'image/webp',
    });
    await dependencies.repositories.savePreview(previewKey, previewBlob);
    const runtime = dependencies.runtimeRegistry.register(asset.id, previewBlob);
    return {
      asset,
      ...(profile !== undefined && { profile }),
      previewKey,
      runtime,
      inspection,
    };
  } catch (error) {
    await Promise.allSettled([
      dependencies.repositories.removeOriginal(blobKey),
      dependencies.repositories.removePreview(previewKey),
    ]);
    throw error;
  }
}
