import { readClassicTiffMetadata } from './tiff-reader';

const MARKER_PREFIX = 0xff;
const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0;
const APP1 = 0xe1;
const JFIF_SIGNATURE = [0x4a, 0x46, 0x49, 0x46, 0] as const;
const EXIF_SIGNATURE = [0x45, 0x78, 0x69, 0x66, 0, 0] as const;

/** Density fields independently parsed from a JPEG's JFIF and EXIF segments. */
export interface JpegDensityMetadata {
  readonly jfif?: Readonly<{ unit: number; xDensity: number; yDensity: number }>;
  readonly exif?: Readonly<{ resolutionUnit?: number; ppiX?: number; ppiY?: number }>;
}

interface Segment {
  marker: number;
  start: number;
  payloadStart: number;
  end: number;
}

const ensureJpeg = (bytes: Uint8Array) => {
  if (bytes.length < 4 || bytes[0] !== MARKER_PREFIX || bytes[1] !== SOI) {
    throw new Error('不是有效的 JPEG：缺少 SOI 标记。');
  }
};

const startsWith = (bytes: Uint8Array, offset: number, signature: readonly number[]) =>
  signature.every((value, index) => bytes[offset + index] === value);

const isStandaloneMarker = (marker: number) =>
  marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9);

const readSegment = (bytes: Uint8Array, start: number): Segment => {
  if (bytes[start] !== MARKER_PREFIX) {
    throw new Error(`JPEG 段在偏移 ${start} 处缺少标记前缀。`);
  }
  let markerOffset = start + 1;
  while (bytes[markerOffset] === MARKER_PREFIX) markerOffset += 1;
  const marker = bytes[markerOffset];
  if (marker === undefined || marker === 0) {
    throw new Error(`JPEG 段在偏移 ${start} 处包含无效标记。`);
  }
  if (isStandaloneMarker(marker)) {
    return { marker, start, payloadStart: markerOffset + 1, end: markerOffset + 1 };
  }
  const lengthOffset = markerOffset + 1;
  if (lengthOffset + 2 > bytes.length) throw new Error('JPEG 段长度字段不完整。');
  const length = (bytes[lengthOffset]! << 8) | bytes[lengthOffset + 1]!;
  if (length < 2) throw new Error(`JPEG 段 0x${marker.toString(16)} 的长度无效。`);
  const end = lengthOffset + length;
  if (end > bytes.length) throw new Error('JPEG 段超出文件边界。');
  return { marker, start, payloadStart: lengthOffset + 2, end };
};

const concatBytes = (parts: readonly Uint8Array[]) => {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(length);
  let offset = 0;
  parts.forEach((part) => {
    result.set(part, offset);
    offset += part.length;
  });
  return result;
};

const createJfifSegment = (ppi: number) =>
  new Uint8Array([
    0xff,
    APP0,
    0,
    16,
    ...JFIF_SIGNATURE,
    1,
    2,
    1,
    (ppi >>> 8) & 0xff,
    ppi & 0xff,
    (ppi >>> 8) & 0xff,
    ppi & 0xff,
    0,
    0,
  ]);

const createExifTiff = (ppi: number) => {
  const bytes = new Uint8Array(66);
  const view = new DataView(bytes.buffer);
  bytes[0] = 0x49;
  bytes[1] = 0x49;
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 3, true);
  const writeEntry = (offset: number, tag: number, type: number, value: number) => {
    view.setUint16(offset, tag, true);
    view.setUint16(offset + 2, type, true);
    view.setUint32(offset + 4, 1, true);
    if (type === 3) view.setUint16(offset + 8, value, true);
    else view.setUint32(offset + 8, value, true);
  };
  writeEntry(10, 0x011a, 5, 50);
  writeEntry(22, 0x011b, 5, 58);
  writeEntry(34, 0x0128, 3, 2);
  view.setUint32(46, 0, true);
  view.setUint32(50, ppi, true);
  view.setUint32(54, 1, true);
  view.setUint32(58, ppi, true);
  view.setUint32(62, 1, true);
  return bytes;
};

const createExifSegment = (ppi: number) => {
  const payload = concatBytes([new Uint8Array(EXIF_SIGNATURE), createExifTiff(ppi)]);
  const length = payload.length + 2;
  return concatBytes([new Uint8Array([0xff, APP1, (length >>> 8) & 0xff, length & 0xff]), payload]);
};

const isDensitySegment = (bytes: Uint8Array, segment: Segment) =>
  (segment.marker === APP0 && startsWith(bytes, segment.payloadStart, JFIF_SIGNATURE)) ||
  (segment.marker === APP1 && startsWith(bytes, segment.payloadStart, EXIF_SIGNATURE));

const requireJpegPpi = (ppi: number) => {
  if (!Number.isInteger(ppi) || ppi < 1 || ppi > 65_535) {
    throw new RangeError('JPEG PPI 必须是 1 到 65535 之间的整数。');
  }
};

/** Replace JPEG density metadata while leaving compressed image data untouched. */
export function writeJpegDensity(input: ArrayBuffer | Uint8Array, ppi: number): Uint8Array {
  requireJpegPpi(ppi);
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  ensureJpeg(bytes);
  const parts: Uint8Array[] = [
    bytes.subarray(0, 2),
    createJfifSegment(ppi),
    createExifSegment(ppi),
  ];
  let offset = 2;
  while (offset < bytes.length) {
    const segment = readSegment(bytes, offset);
    if (segment.marker === SOS || segment.marker === EOI) {
      parts.push(bytes.subarray(offset));
      return concatBytes(parts);
    }
    if (!isDensitySegment(bytes, segment)) parts.push(bytes.subarray(segment.start, segment.end));
    offset = segment.end;
  }
  throw new Error('JPEG 缺少 SOS 或 EOI 结束结构。');
}

/** Read JFIF and EXIF density fields without decoding JPEG pixels. */
export function readJpegDensity(input: ArrayBuffer | Uint8Array): JpegDensityMetadata {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  ensureJpeg(bytes);
  let jfif: JpegDensityMetadata['jfif'];
  let exif: JpegDensityMetadata['exif'];
  let offset = 2;
  while (offset < bytes.length) {
    const segment = readSegment(bytes, offset);
    if (segment.marker === SOS || segment.marker === EOI) break;
    if (
      jfif === undefined &&
      segment.marker === APP0 &&
      startsWith(bytes, segment.payloadStart, JFIF_SIGNATURE)
    ) {
      if (segment.payloadStart + 12 > segment.end) throw new Error('JFIF 密度段不完整。');
      jfif = {
        unit: bytes[segment.payloadStart + 7]!,
        xDensity: (bytes[segment.payloadStart + 8]! << 8) | bytes[segment.payloadStart + 9]!,
        yDensity: (bytes[segment.payloadStart + 10]! << 8) | bytes[segment.payloadStart + 11]!,
      };
    }
    if (
      exif === undefined &&
      segment.marker === APP1 &&
      startsWith(bytes, segment.payloadStart, EXIF_SIGNATURE)
    ) {
      const tiffStart = segment.payloadStart + EXIF_SIGNATURE.length;
      const metadata = readClassicTiffMetadata(bytes.subarray(tiffStart, segment.end));
      exif = {
        ...(metadata.resolutionUnit !== undefined && {
          resolutionUnit: metadata.resolutionUnit,
        }),
        ...(metadata.ppiX !== undefined && { ppiX: metadata.ppiX }),
        ...(metadata.ppiY !== undefined && { ppiY: metadata.ppiY }),
      };
    }
    offset = segment.end;
  }
  return { ...(jfif !== undefined && { jfif }), ...(exif !== undefined && { exif }) };
}

/** Reject an encoded JPEG unless both density representations match. */
export function assertJpegDensity(input: ArrayBuffer | Uint8Array, ppi: number): void {
  requireJpegPpi(ppi);
  const metadata = readJpegDensity(input);
  if (
    metadata.jfif?.unit !== 1 ||
    metadata.jfif.xDensity !== ppi ||
    metadata.jfif.yDensity !== ppi ||
    metadata.exif?.resolutionUnit !== 2 ||
    metadata.exif.ppiX !== ppi ||
    metadata.exif.ppiY !== ppi
  ) {
    throw new Error(`JPEG PPI 元数据验证失败：期望 ${ppi} PPI。`);
  }
}
