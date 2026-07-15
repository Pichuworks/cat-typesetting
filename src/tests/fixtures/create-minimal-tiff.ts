interface MinimalTiffOptions {
  byteOrder?: 'little-endian' | 'big-endian';
  width?: number;
  height?: number;
  bitsPerSample?: readonly number[];
  compression?: number;
  samplesPerPixel?: number;
  ppi?: number;
  iccProfile?: Uint8Array;
}

interface FixtureEntry {
  tag: number;
  type: number;
  values: readonly number[] | Uint8Array;
}

/** Create a metadata-only classic TIFF fixture for parser tests. */
export function createMinimalTiff(options: MinimalTiffOptions = {}): Uint8Array {
  const littleEndian = options.byteOrder !== 'big-endian';
  const bits = options.bitsPerSample ?? [16, 16, 16];
  const ppi = options.ppi ?? 600;
  const entries: FixtureEntry[] = [
    { tag: 256, type: 4, values: [options.width ?? 32] },
    { tag: 257, type: 4, values: [options.height ?? 24] },
    { tag: 258, type: 3, values: bits },
    { tag: 259, type: 3, values: [options.compression ?? 8] },
    { tag: 262, type: 3, values: [2] },
    { tag: 277, type: 3, values: [options.samplesPerPixel ?? 3] },
    { tag: 282, type: 5, values: [ppi, 1] },
    { tag: 283, type: 5, values: [ppi, 1] },
    { tag: 296, type: 3, values: [2] },
    { tag: 317, type: 3, values: [2] },
    { tag: 322, type: 4, values: [16] },
    { tag: 323, type: 4, values: [16] },
    { tag: 34675, type: 7, values: options.iccProfile ?? new Uint8Array([1, 2, 3, 4, 5]) },
  ];
  const typeSize = (type: number) => (type === 3 ? 2 : type === 4 ? 4 : type === 5 ? 8 : 1);
  const ifdOffset = 8;
  const ifdSize = 2 + entries.length * 12 + 4;
  let externalOffset = ifdOffset + ifdSize;
  const externalSizes = entries.map((entry) => {
    const count = entry.values.length;
    const size = entry.type === 5 ? 8 : typeSize(entry.type) * count;
    if (size <= 4) return 0;
    const padding = size % 2;
    externalOffset += size + padding;
    return size;
  });
  const bytes = new Uint8Array(externalOffset);
  const view = new DataView(bytes.buffer);
  bytes.set(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  view.setUint16(2, 42, littleEndian);
  view.setUint32(4, ifdOffset, littleEndian);
  view.setUint16(ifdOffset, entries.length, littleEndian);

  let dataOffset = ifdOffset + ifdSize;
  entries.forEach((entry, index) => {
    const offset = ifdOffset + 2 + index * 12;
    const size = externalSizes[index] ?? 0;
    view.setUint16(offset, entry.tag, littleEndian);
    view.setUint16(offset + 2, entry.type, littleEndian);
    view.setUint32(offset + 4, entry.type === 5 ? 1 : entry.values.length, littleEndian);
    const target = size > 0 ? dataOffset : offset + 8;
    if (size > 0) view.setUint32(offset + 8, target, littleEndian);
    if (entry.values instanceof Uint8Array) {
      bytes.set(entry.values, target);
    } else if (entry.type === 3) {
      entry.values.forEach((value, valueIndex) =>
        view.setUint16(target + valueIndex * 2, value, littleEndian),
      );
    } else if (entry.type === 4) {
      entry.values.forEach((value, valueIndex) =>
        view.setUint32(target + valueIndex * 4, value, littleEndian),
      );
    } else if (entry.type === 5) {
      view.setUint32(target, entry.values[0] ?? 0, littleEndian);
      view.setUint32(target + 4, entry.values[1] ?? 1, littleEndian);
    }
    if (size > 0) dataOffset += size + (size % 2);
  });
  view.setUint32(ifdOffset + 2 + entries.length * 12, 0, littleEndian);
  return bytes;
}
