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

export interface TiffDataRange {
  offset: number;
  byteLength: number;
}

/** Minimal synchronous random-access surface used for large OPFS TIFF verification. */
export interface TiffRandomAccessReader {
  readonly size: number;
  read(offset: number, byteLength: number): Uint8Array;
}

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
  iccProfileRange?: TiffDataRange;
}

interface IfdEntry {
  tag: number;
  type: number;
  count: number;
  dataOffset: number;
  byteLength: number;
}

const ensureRange = (size: number, offset: number, byteLength: number) => {
  if (
    !Number.isSafeInteger(size) ||
    !Number.isSafeInteger(offset) ||
    !Number.isSafeInteger(byteLength) ||
    size < 0 ||
    offset < 0 ||
    byteLength < 0 ||
    offset + byteLength > size
  ) {
    throw new Error(`TIFF data range is invalid: offset=${offset}, length=${byteLength}`);
  }
};

const readExact = (reader: TiffRandomAccessReader, offset: number, byteLength: number) => {
  ensureRange(reader.size, offset, byteLength);
  const bytes = reader.read(offset, byteLength);
  if (bytes.byteLength !== byteLength) {
    throw new Error(
      `TIFF random-access read was incomplete: offset=${offset}, expected=${byteLength}, actual=${bytes.byteLength}`,
    );
  }
  return bytes;
};

const viewOf = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

const getTypeSize = (type: number) => {
  const size = TIFF_TYPE_SIZES[type];
  if (size === undefined) throw new Error(`Unsupported TIFF field type: ${type}`);
  return size;
};

const readUnsigned = (view: DataView, offset: number, size: number, littleEndian: boolean) => {
  if (size === 1) return view.getUint8(offset);
  if (size === 2) return view.getUint16(offset, littleEndian);
  if (size === 4) return view.getUint32(offset, littleEndian);
  throw new Error(`Unsupported TIFF integer width: ${size}`);
};

const readEntry = (
  reader: TiffRandomAccessReader,
  offset: number,
  littleEndian: boolean,
): IfdEntry => {
  const view = viewOf(readExact(reader, offset, 12));
  const tag = view.getUint16(0, littleEndian);
  const type = view.getUint16(2, littleEndian);
  const count = view.getUint32(4, littleEndian);
  const byteLength = getTypeSize(type) * count;
  if (!Number.isSafeInteger(byteLength)) throw new Error('TIFF field byte length overflow');
  const dataOffset = byteLength <= 4 ? offset + 8 : view.getUint32(8, littleEndian);
  ensureRange(reader.size, dataOffset, byteLength);
  return { tag, type, count, dataOffset, byteLength };
};

const readNumericValues = (
  reader: TiffRandomAccessReader,
  entry: IfdEntry,
  littleEndian: boolean,
): number[] => {
  const typeSize = getTypeSize(entry.type);
  const view = viewOf(readExact(reader, entry.dataOffset, entry.byteLength));
  const values: number[] = [];
  for (let index = 0; index < entry.count; index += 1) {
    const offset = index * typeSize;
    if (entry.type === 5 || entry.type === 10) {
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
      values.push(view.getInt32(offset, littleEndian));
      continue;
    }
    values.push(readUnsigned(view, offset, typeSize, littleEndian));
  }
  return values;
};

const first = (values: ReadonlyMap<number, number[]>, tag: number) => values.get(tag)?.[0];

/** Parse the first IFD without decoding pixels or requiring a contiguous TIFF buffer. */
export function readClassicTiffMetadataFromReader(
  reader: TiffRandomAccessReader,
  options: { includeIccBytes?: boolean } = {},
): TiffMetadata {
  const header = viewOf(readExact(reader, 0, 8));
  const marker = String.fromCharCode(header.getUint8(0), header.getUint8(1));
  if (marker !== 'II' && marker !== 'MM')
    throw new Error('Not a TIFF file: invalid byte-order marker');
  const littleEndian = marker === 'II';
  if (header.getUint16(2, littleEndian) !== 42) {
    throw new Error('Only classic TIFF files are supported by this metadata reader');
  }

  const ifdOffset = header.getUint32(4, littleEndian);
  const entryCount = viewOf(readExact(reader, ifdOffset, 2)).getUint16(0, littleEndian);
  ensureRange(reader.size, ifdOffset + 2, entryCount * 12 + 4);

  const numeric = new Map<number, number[]>();
  let iccProfile: Uint8Array | undefined;
  let iccProfileRange: TiffDataRange | undefined;
  for (let index = 0; index < entryCount; index += 1) {
    const entry = readEntry(reader, ifdOffset + 2 + index * 12, littleEndian);
    if (entry.tag === TIFF_TAGS.iccProfile) {
      iccProfileRange = { offset: entry.dataOffset, byteLength: entry.count };
      if (options.includeIccBytes === true) {
        iccProfile = readExact(reader, entry.dataOffset, entry.count).slice();
      }
    } else if (
      Object.values(TIFF_TAGS).includes(entry.tag as (typeof TIFF_TAGS)[keyof typeof TIFF_TAGS])
    ) {
      numeric.set(entry.tag, readNumericValues(reader, entry, littleEndian));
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
  if (iccProfileRange !== undefined) metadata.iccProfileRange = iccProfileRange;
  return metadata;
}

/** Parse a classic TIFF already held in memory. */
export function readClassicTiffMetadata(input: ArrayBuffer | Uint8Array): TiffMetadata {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return readClassicTiffMetadataFromReader(
    {
      size: bytes.byteLength,
      read(offset, byteLength) {
        return bytes.subarray(offset, offset + byteLength);
      },
    },
    { includeIccBytes: true },
  );
}
