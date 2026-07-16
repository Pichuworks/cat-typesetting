const PNG_SIGNATURE = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const PHYS_TYPE = new Uint8Array([112, 72, 89, 115]);
const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value;
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return crc >>> 0;
});

export interface PngMetadata {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  pixelsPerMetreX: number;
  pixelsPerMetreY: number;
  densityUnit: number;
  ppiX: number;
  ppiY: number;
}

interface PngChunk {
  type: string;
  start: number;
  end: number;
  dataStart: number;
  dataEnd: number;
}

const readU32 = (bytes: Uint8Array, offset: number) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(offset, false);

const writeU32 = (bytes: Uint8Array, offset: number, value: number) =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).setUint32(offset, value, false);

const crc32 = (bytes: Uint8Array, start = 0, end = bytes.byteLength) => {
  let crc = 0xffffffff;
  for (let index = start; index < end; index += 1) {
    crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[index]!) & 0xff]!;
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const chunkType = (bytes: Uint8Array, offset: number) =>
  String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!);

const parseChunks = (bytes: Uint8Array): PngChunk[] => {
  if (
    bytes.byteLength < PNG_SIGNATURE.byteLength + 12 ||
    PNG_SIGNATURE.some((value, index) => bytes[index] !== value)
  ) {
    throw new Error('Invalid PNG signature');
  }
  const chunks: PngChunk[] = [];
  let offset = PNG_SIGNATURE.byteLength;
  let ended = false;
  while (offset < bytes.byteLength) {
    if (bytes.byteLength - offset < 12) throw new Error('Truncated PNG chunk');
    const length = readU32(bytes, offset);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const end = dataEnd + 4;
    if (end > bytes.byteLength) throw new Error('PNG chunk exceeds file bounds');
    const expectedCrc = readU32(bytes, dataEnd);
    if (crc32(bytes, offset + 4, dataEnd) !== expectedCrc) throw new Error('PNG CRC mismatch');
    const type = chunkType(bytes, offset + 4);
    chunks.push({ type, start: offset, end, dataStart, dataEnd });
    offset = end;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended || offset !== bytes.byteLength) throw new Error('PNG must end at IEND');
  if (chunks[0]?.type !== 'IHDR' || chunks[0].dataEnd - chunks[0].dataStart !== 13) {
    throw new Error('PNG must start with a valid IHDR');
  }
  return chunks;
};

const makeChunk = (type: Uint8Array, data: Uint8Array) => {
  const bytes = new Uint8Array(12 + data.byteLength);
  writeU32(bytes, 0, data.byteLength);
  bytes.set(type, 4);
  bytes.set(data, 8);
  writeU32(bytes, bytes.byteLength - 4, crc32(bytes, 4, bytes.byteLength - 4));
  return bytes;
};

/** Read dimensions and the unique physical-density chunk with CRC validation. */
export function readPngMetadata(bytes: Uint8Array): PngMetadata {
  const chunks = parseChunks(bytes);
  const header = chunks[0]!;
  const densityChunks = chunks.filter((chunk) => chunk.type === 'pHYs');
  if (densityChunks.length !== 1) throw new Error('PNG must contain exactly one pHYs chunk');
  const density = densityChunks[0]!;
  if (density.dataEnd - density.dataStart !== 9) throw new Error('Invalid PNG pHYs length');
  const pixelsPerMetreX = readU32(bytes, density.dataStart);
  const pixelsPerMetreY = readU32(bytes, density.dataStart + 4);
  const densityUnit = bytes[density.dataStart + 8]!;
  if (densityUnit !== 1) throw new Error('PNG pHYs density must use metres');
  return {
    width: readU32(bytes, header.dataStart),
    height: readU32(bytes, header.dataStart + 4),
    bitDepth: bytes[header.dataStart + 8]!,
    colorType: bytes[header.dataStart + 9]!,
    pixelsPerMetreX,
    pixelsPerMetreY,
    densityUnit,
    ppiX: pixelsPerMetreX * 0.0254,
    ppiY: pixelsPerMetreY * 0.0254,
  };
}

/** Replace conflicting pHYs chunks with one density derived from target PPI. */
export function writePngDensity(bytes: Uint8Array, ppi: number): Uint8Array {
  if (!Number.isInteger(ppi) || ppi <= 0)
    throw new RangeError('PNG PPI must be a positive integer');
  const pixelsPerMetre = Math.round(ppi / 0.0254);
  if (pixelsPerMetre > 0xffffffff) throw new RangeError('PNG density exceeds pHYs limits');
  const chunks = parseChunks(bytes);
  const densityData = new Uint8Array(9);
  writeU32(densityData, 0, pixelsPerMetre);
  writeU32(densityData, 4, pixelsPerMetre);
  densityData[8] = 1;
  const densityChunk = makeChunk(PHYS_TYPE, densityData);
  const retained = chunks.filter((chunk) => chunk.type !== 'pHYs');
  const total =
    PNG_SIGNATURE.byteLength +
    densityChunk.byteLength +
    retained.reduce((sum, chunk) => sum + chunk.end - chunk.start, 0);
  const output = new Uint8Array(total);
  output.set(PNG_SIGNATURE, 0);
  let offset = PNG_SIGNATURE.byteLength;
  retained.forEach((chunk, index) => {
    output.set(bytes.subarray(chunk.start, chunk.end), offset);
    offset += chunk.end - chunk.start;
    if (index === 0) {
      output.set(densityChunk, offset);
      offset += densityChunk.byteLength;
    }
  });
  return output;
}
