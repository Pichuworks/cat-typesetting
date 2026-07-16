import type { IccProfileResource } from '@/domain/project';

const signature = (bytes: Uint8Array, offset: number) =>
  String.fromCharCode(...bytes.slice(offset, offset + 4));

const colorSpaceFromSignature = (value: string): IccProfileResource['colorSpace'] => {
  const normalized = value.trim().toUpperCase();
  if (normalized === 'RGB') return 'rgb';
  if (normalized === 'CMYK') return 'cmyk';
  if (normalized === 'GRAY') return 'gray';
  throw new Error(`不支持的 ICC 色彩空间签名：${normalized || 'unknown'}`);
};

/** Validate the fixed ICC header before invoking the heavier LittleCMS worker. */
export function inspectIccProfileBytes(bytes: Uint8Array): {
  colorSpace: IccProfileResource['colorSpace'];
  declaredLength: number;
} {
  if (bytes.byteLength < 128) throw new Error('ICC 文件头不足 128 bytes');
  const declaredLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
    0,
    false,
  );
  if (declaredLength !== bytes.byteLength) {
    throw new Error(`ICC 头声明长度与文件不一致：${declaredLength} / ${bytes.byteLength} bytes`);
  }
  if (signature(bytes, 36) !== 'acsp') throw new Error('文件缺少 ICC acsp 签名');
  return {
    colorSpace: colorSpaceFromSignature(signature(bytes, 16)),
    declaredLength,
  };
}
