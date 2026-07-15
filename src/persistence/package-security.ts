import { strFromU8 } from 'fflate';

export const PACKAGE_LIMITS = {
  maxEntries: 512,
  maxEntryBytes: 1024 ** 3,
  maxTotalBytes: 2 * 1024 ** 3,
  maxCompressionRatio: 200,
} as const;

export interface ZipDirectoryEntry {
  path: string;
  compressedBytes: number;
  uncompressedBytes: number;
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

const requireRange = (bytes: Uint8Array, offset: number, length: number, label: string) => {
  if (offset < 0 || length < 0 || offset + length > bytes.byteLength) {
    throw new Error(`工程包 ZIP 结构损坏：${label}`);
  }
};

const safePackagePath = (path: string) => {
  if (
    path.length === 0 ||
    path.length > 512 ||
    path.includes('\\') ||
    path.includes('\0') ||
    path.startsWith('/') ||
    /^[A-Za-z]:/.test(path) ||
    path.endsWith('/')
  ) {
    throw new Error(`工程包包含不安全路径：${path || '(empty)'}`);
  }
  const segments = path.split('/');
  if (
    segments.some(
      (segment) =>
        segment.length === 0 ||
        segment === '.' ||
        segment === '..' ||
        ['__proto__', 'prototype', 'constructor'].includes(segment),
    )
  ) {
    throw new Error(`工程包包含不安全路径：${path}`);
  }
};

const findEndOfCentralDirectory = (view: DataView) => {
  const minimum = Math.max(0, view.byteLength - 65_557);
  for (let offset = view.byteLength - 22; offset >= minimum; offset -= 1) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) return offset;
  }
  throw new Error('不是有效的 ZIP 工程包：缺少中央目录');
};

/** Validate declared ZIP structure and limits before decompression allocates output bytes. */
export function inspectProjectPackageZip(bytes: Uint8Array): readonly ZipDirectoryEntry[] {
  if (bytes.byteLength < 22) throw new Error('工程包文件过短');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEndOfCentralDirectory(view);
  requireRange(bytes, eocd, 22, 'EOCD');
  const disk = view.getUint16(eocd + 4, true);
  const centralDisk = view.getUint16(eocd + 6, true);
  const diskEntries = view.getUint16(eocd + 8, true);
  const entryCount = view.getUint16(eocd + 10, true);
  const centralBytes = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  const commentBytes = view.getUint16(eocd + 20, true);
  if (disk !== 0 || centralDisk !== 0 || diskEntries !== entryCount) {
    throw new Error('不支持分卷 ZIP 工程包');
  }
  if (entryCount === 0 || entryCount > PACKAGE_LIMITS.maxEntries) {
    throw new Error(`工程包条目数超限：${entryCount}`);
  }
  if (
    centralBytes === 0xffff_ffff ||
    centralOffset === 0xffff_ffff ||
    eocd + 22 + commentBytes !== bytes.byteLength
  ) {
    throw new Error('不支持 ZIP64 或尾部附加数据');
  }
  requireRange(bytes, centralOffset, centralBytes, 'central directory');
  if (centralOffset + centralBytes !== eocd) throw new Error('ZIP 中央目录边界不一致');

  const entries: ZipDirectoryEntry[] = [];
  const paths = new Set<string>();
  let totalBytes = 0;
  let cursor = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    requireRange(bytes, cursor, 46, `central entry ${index}`);
    if (view.getUint32(cursor, true) !== CENTRAL_SIGNATURE) {
      throw new Error(`ZIP 中央目录条目 ${index} 签名错误`);
    }
    const flags = view.getUint16(cursor + 8, true);
    const method = view.getUint16(cursor + 10, true);
    const compressedBytes = view.getUint32(cursor + 20, true);
    const uncompressedBytes = view.getUint32(cursor + 24, true);
    const nameBytes = view.getUint16(cursor + 28, true);
    const extraBytes = view.getUint16(cursor + 30, true);
    const entryCommentBytes = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    if (
      compressedBytes === 0xffff_ffff ||
      uncompressedBytes === 0xffff_ffff ||
      localOffset === 0xffff_ffff
    ) {
      throw new Error('不支持 ZIP64 工程包条目');
    }
    if ((flags & 1) !== 0) throw new Error('不支持加密 ZIP 工程包');
    if (method !== 0 && method !== 8) throw new Error(`不支持 ZIP 压缩方法：${method}`);
    requireRange(bytes, cursor + 46, nameBytes + extraBytes + entryCommentBytes, 'entry fields');
    const path = strFromU8(bytes.subarray(cursor + 46, cursor + 46 + nameBytes));
    safePackagePath(path);
    if (paths.has(path)) throw new Error(`工程包包含重复路径：${path}`);
    paths.add(path);
    if (uncompressedBytes > PACKAGE_LIMITS.maxEntryBytes) {
      throw new Error(`工程包条目过大：${path}`);
    }
    if (
      uncompressedBytes > 0 &&
      (compressedBytes === 0 ||
        uncompressedBytes / compressedBytes > PACKAGE_LIMITS.maxCompressionRatio)
    ) {
      throw new Error(`工程包条目压缩率异常：${path}`);
    }
    totalBytes += uncompressedBytes;
    if (totalBytes > PACKAGE_LIMITS.maxTotalBytes) throw new Error('工程包解压总大小超限');

    requireRange(bytes, localOffset, 30, `local header ${path}`);
    if (view.getUint32(localOffset, true) !== LOCAL_SIGNATURE) {
      throw new Error(`ZIP 本地条目签名错误：${path}`);
    }
    const localFlags = view.getUint16(localOffset + 6, true);
    const localMethod = view.getUint16(localOffset + 8, true);
    const localNameBytes = view.getUint16(localOffset + 26, true);
    const localExtraBytes = view.getUint16(localOffset + 28, true);
    requireRange(bytes, localOffset + 30, localNameBytes + localExtraBytes, 'local entry fields');
    const localPath = strFromU8(
      bytes.subarray(localOffset + 30, localOffset + 30 + localNameBytes),
    );
    if (localPath !== path || localFlags !== flags || localMethod !== method) {
      throw new Error(`ZIP 本地条目与中央目录不一致：${path}`);
    }
    entries.push({ path, compressedBytes, uncompressedBytes });
    cursor += 46 + nameBytes + extraBytes + entryCommentBytes;
  }
  if (cursor !== centralOffset + centralBytes) throw new Error('ZIP 中央目录长度不一致');
  return entries;
}
