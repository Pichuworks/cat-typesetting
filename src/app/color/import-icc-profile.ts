import { sha256 } from 'hash-wasm';
import { IccProfileResourceSchema, type IccProfileResource } from '@/domain/project';
import { inspectIccProfileBytes } from './icc-profile-binary';
import { validateIccProfile } from './icc-profile-validation-client';

export const MAX_ICC_PROFILE_BYTES = 16 * 1024 * 1024;

type LinkedIccProfileResource = Extract<IccProfileResource, { relinkState: 'linked' }>;

export interface PreparedIccProfile {
  profile: LinkedIccProfileResource;
  blob: Blob;
}

/** Fully validate an independent ICC and prepare serializable metadata without persistence. */
export async function prepareIccProfile(
  file: File,
  signal?: AbortSignal,
): Promise<PreparedIccProfile> {
  if (file.size > MAX_ICC_PROFILE_BYTES) throw new Error('ICC 配置超过 16 MiB 限制');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = inspectIccProfileBytes(bytes);
  const verified = await validateIccProfile(bytes, signal);
  if (verified.colorSpace !== header.colorSpace) throw new Error('ICC Worker 色彩空间验证不一致');
  const digest = await sha256(bytes);
  const profile = IccProfileResourceSchema.parse({
    id: `icc-${digest.slice(0, 16)}`,
    name: file.name,
    sha256: digest,
    byteLength: bytes.byteLength,
    colorSpace: header.colorSpace,
    relinkState: 'linked',
    blobKey: `profile:${digest}`,
  });
  if (profile.relinkState !== 'linked') throw new Error('ICC 导入结果状态无效');
  return { profile, blob: file };
}
