import { sha256 } from 'hash-wasm';
import { IccProfileResourceSchema, type IccProfileResource } from '@/domain/project';
import { inspectIccProfileBytes } from './icc-profile-binary';

export interface IccProfileRelinkRepositories {
  saveProfile(key: string, blob: Blob): Promise<void>;
}

type LinkedIccProfileResource = Extract<IccProfileResource, { relinkState: 'linked' }>;

/** Validate and persist the exact ICC bytes named by an existing missing descriptor. */
export async function relinkIccProfile(
  file: File,
  expected: IccProfileResource,
  repositories: IccProfileRelinkRepositories,
): Promise<LinkedIccProfileResource> {
  if (expected.relinkState !== 'missing') throw new Error('只能重新链接当前缺失的 ICC 配置');
  if (file.size !== expected.byteLength) {
    throw new Error(
      `ICC 文件长度不匹配：需要 ${expected.byteLength} bytes，实际 ${file.size} bytes`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const { colorSpace } = inspectIccProfileBytes(bytes);
  if (colorSpace !== expected.colorSpace) {
    throw new Error(`ICC 色彩空间不匹配：需要 ${expected.colorSpace}，实际 ${colorSpace}`);
  }
  const digest = await sha256(bytes);
  if (digest !== expected.sha256) throw new Error('ICC SHA-256 与工程描述不匹配');
  const blobKey = expected.blobKey ?? `profile:${digest}`;
  await repositories.saveProfile(blobKey, file);
  const profile = IccProfileResourceSchema.parse({
    ...expected,
    relinkState: 'linked',
    blobKey,
  });
  if (profile.relinkState !== 'linked') throw new Error('ICC 重链结果状态无效');
  return profile;
}
