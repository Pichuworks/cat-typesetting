import { sha256 } from 'hash-wasm';
import { IccProfileResourceSchema, type IccProfileResource } from '@/domain/project';

export interface IccProfileRelinkRepositories {
  saveProfile(key: string, blob: Blob): Promise<void>;
}

type LinkedIccProfileResource = Extract<IccProfileResource, { relinkState: 'linked' }>;

const signature = (bytes: Uint8Array, offset: number) =>
  String.fromCharCode(...bytes.slice(offset, offset + 4));

const colorSpaceFromSignature = (value: string): IccProfileResource['colorSpace'] => {
  const normalized = value.trim().toUpperCase();
  if (normalized === 'RGB') return 'rgb';
  if (normalized === 'CMYK') return 'cmyk';
  if (normalized === 'GRAY') return 'gray';
  throw new Error(`不支持的 ICC 色彩空间签名：${normalized || 'unknown'}`);
};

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
  if (bytes.byteLength < 128) throw new Error('ICC 文件头不足 128 bytes');
  const declaredLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
    0,
    false,
  );
  if (declaredLength !== bytes.byteLength) {
    throw new Error(`ICC 头声明长度与文件不一致：${declaredLength} / ${bytes.byteLength} bytes`);
  }
  if (signature(bytes, 36) !== 'acsp') throw new Error('文件缺少 ICC acsp 签名');
  const colorSpace = colorSpaceFromSignature(signature(bytes, 16));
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
