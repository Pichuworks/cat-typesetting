const TIFF_TAGS = {
  imageWidth: 256,
  imageLength: 257,
  bitsPerSample: 258,
  compression: 259,
  photometricInterpretation: 262,
  samplesPerPixel: 277,
  xResolution: 282,
  yResolution: 283,
  resolutionUnit: 296,
  predictor: 317,
  tileWidth: 322,
  tileLength: 323,
  iccProfile: 34675,
} as const;

const TIFF_TYPE_SIZES: Readonly<Record<number, number>> = {
  1: 1,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
  7: 1,
  9: 4,
  10: 8,
};

export type TiffByteOrder = 'little-endian' | 'big-endian';

/** Metadata needed to verify production TIFF encoder output. */
export interface TiffMetadata {
  byteOrder: TiffByteOrder;
  width?: number;
  height?: number;
  bitsPerSample: number[];
  compression?: number;
  photometricInterpretation?: number;
  samplesPerPixel?: number;
  xResolution?: number;
  yResolution?: number;
  resolutionUnit?: number;
  ppiX?: number;
  ppiY?: number;
  predictor?: number;
  tileWidth?: number;
  tileLength?: number;
  iccProfile?: Uint8Array;
}

interface IfdEntry {
  tag: number;
  type: number;
  count: number;
  dataOffset: number;
}

const ensureRange = (view: DataView, offset: number, byteLength: number) => {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    byteLength < 0 ||
    offset + byteLength > view.byteLength
  ) {
    throw new Error(`TIFF data range is invalid: offset=${offset}, length=${byteLength}`);
  }
};

const getTypeSize = (type: number) => {
  const size = TIFF_TYPE_SIZES[type];
  if (size === undefined) throw new Error(`Unsupported TIFF field type: ${type}`);
  return size;
};

const readUnsigned = (view: DataView, offset: number, size: number, littleEndian: boolean) => {
  ensureRange(view, offset, size);
  if (size === 1) return view.getUint8(offset);
  if (size === 2) return view.getUint16(offset, littleEndian);
  if (size === 4) return view.getUint32(offset, littleEndian);
  throw new Error(`Unsupported TIFF integer width: ${size}`);
};

const readEntry = (view: DataView, offset: number, littleEndian: boolean): IfdEntry => {
  ensureRange(view, offset, 12);
  const tag = view.getUint16(offset, littleEndian);
  const type = view.getUint16(offset + 2, littleEndian);
  const count = view.getUint32(offset + 4, littleEndian);
  const byteLength = getTypeSize(type) * count;
  const dataOffset = byteLength <= 4 ? offset + 8 : view.getUint32(offset + 8, littleEndian);
  ensureRange(view, dataOffset, byteLength);
  return { tag, type, count, dataOffset };
};

const readNumericValues = (view: DataView, entry: IfdEntry, littleEndian: boolean): number[] => {
  const typeSize = getTypeSize(entry.type);
  const values: number[] = [];
  for (let index = 0; index < entry.count; index += 1) {
    const offset = entry.dataOffset + index * typeSize;
    if (entry.type === 5 || entry.type === 10) {
      ensureRange(view, offset, 8);
      const signed = entry.type === 10;
      const numerator = signed
        ? view.getInt32(offset, littleEndian)
        : view.getUint32(offset, littleEndian);
      const denominator = signed
        ? view.getInt32(offset + 4, littleEndian)
        : view.getUint32(offset + 4, littleEndian);
      values.push(denominator === 0 ? Number.NaN : numerator / denominator);
      continue;
    }
    if (entry.type === 9) {
      ensureRange(view, offset, 4);
      values.push(view.getInt32(offset, littleEndian));
      continue;
    }
    values.push(readUnsigned(view, offset, typeSize, littleEndian));
  }
  return values;
};

const first = (values: ReadonlyMap<number, number[]>, tag: number) => values.get(tag)?.[0];

/** Parse the first IFD of a classic TIFF file without decoding its pixels. */
export function readClassicTiffMetadata(input: ArrayBuffer | Uint8Array): TiffMetadata {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  ensureRange(view, 0, 8);

  const marker = String.fromCharCode(view.getUint8(0), view.getUint8(1));
  if (marker !== 'II' && marker !== 'MM')
    throw new Error('Not a TIFF file: invalid byte-order marker');
  const littleEndian = marker === 'II';
  if (view.getUint16(2, littleEndian) !== 42) {
    throw new Error('Only classic TIFF files are supported by this metadata reader');
  }

  const ifdOffset = view.getUint32(4, littleEndian);
  ensureRange(view, ifdOffset, 2);
  const entryCount = view.getUint16(ifdOffset, littleEndian);
  ensureRange(view, ifdOffset + 2, entryCount * 12 + 4);

  const numeric = new Map<number, number[]>();
  let iccProfile: Uint8Array | undefined;
  for (let index = 0; index < entryCount; index += 1) {
    const entry = readEntry(view, ifdOffset + 2 + index * 12, littleEndian);
    if (entry.tag === TIFF_TAGS.iccProfile) {
      iccProfile = bytes.slice(entry.dataOffset, entry.dataOffset + entry.count);
    } else if (
      Object.values(TIFF_TAGS).includes(entry.tag as (typeof TIFF_TAGS)[keyof typeof TIFF_TAGS])
    ) {
      numeric.set(entry.tag, readNumericValues(view, entry, littleEndian));
    }
  }

  const resolutionUnit = first(numeric, TIFF_TAGS.resolutionUnit);
  const xResolution = first(numeric, TIFF_TAGS.xResolution);
  const yResolution = first(numeric, TIFF_TAGS.yResolution);
  const toPpi = (resolution: number | undefined) => {
    if (resolution === undefined) return undefined;
    if (resolutionUnit === 2) return resolution;
    if (resolutionUnit === 3) return resolution * 2.54;
    return undefined;
  };

  const metadata: TiffMetadata = {
    byteOrder: littleEndian ? 'little-endian' : 'big-endian',
    bitsPerSample: numeric.get(TIFF_TAGS.bitsPerSample) ?? [],
  };
  const optionalNumbers = [
    ['width', first(numeric, TIFF_TAGS.imageWidth)],
    ['height', first(numeric, TIFF_TAGS.imageLength)],
    ['compression', first(numeric, TIFF_TAGS.compression)],
    ['photometricInterpretation', first(numeric, TIFF_TAGS.photometricInterpretation)],
    ['samplesPerPixel', first(numeric, TIFF_TAGS.samplesPerPixel)],
    ['xResolution', xResolution],
    ['yResolution', yResolution],
    ['resolutionUnit', resolutionUnit],
    ['ppiX', toPpi(xResolution)],
    ['ppiY', toPpi(yResolution)],
    ['predictor', first(numeric, TIFF_TAGS.predictor)],
    ['tileWidth', first(numeric, TIFF_TAGS.tileWidth)],
    ['tileLength', first(numeric, TIFF_TAGS.tileLength)],
  ] as const satisfies readonly (readonly [keyof TiffMetadata, number | undefined])[];
  optionalNumbers.forEach(([key, value]) => {
    if (value !== undefined) Object.assign(metadata, { [key]: value });
  });
  if (iccProfile !== undefined) metadata.iccProfile = iccProfile;
  return metadata;
}
