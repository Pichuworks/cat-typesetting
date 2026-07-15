const ascii = (value: string) =>
  Uint8Array.from([...value].map((character) => character.charCodeAt(0)));

const writeSignature = (bytes: Uint8Array, offset: number, value: string) => {
  if (value.length !== 4) throw new RangeError('ICC signatures must contain four ASCII characters');
  bytes.set(ascii(value), offset);
};

const fixed16 = (value: number) => Math.round(value * 65_536);

const align4 = (value: number) => (value + 3) & ~3;

const descriptionTag = (value: string) => {
  const text = ascii(`${value}\0`);
  const bytes = new Uint8Array(12 + text.length);
  const view = new DataView(bytes.buffer);
  writeSignature(bytes, 0, 'desc');
  view.setUint32(8, text.length, false);
  bytes.set(text, 12);
  return bytes;
};

const textTag = (value: string) => {
  const text = ascii(value);
  const bytes = new Uint8Array(8 + text.length);
  writeSignature(bytes, 0, 'text');
  bytes.set(text, 8);
  return bytes;
};

const xyzTag = (x: number, y: number, z: number) => {
  const bytes = new Uint8Array(20);
  const view = new DataView(bytes.buffer);
  writeSignature(bytes, 0, 'XYZ ');
  view.setInt32(8, fixed16(x), false);
  view.setInt32(12, fixed16(y), false);
  view.setInt32(16, fixed16(z), false);
  return bytes;
};

const gammaTag = (gamma: number) => {
  const bytes = new Uint8Array(14);
  const view = new DataView(bytes.buffer);
  writeSignature(bytes, 0, 'curv');
  view.setUint32(8, 1, false);
  view.setUint16(12, Math.round(gamma * 256), false);
  return bytes;
};

/** Create a compact ICC v2 grayscale display profile with a 2.2 gamma TRC. */
export function createGrayGamma22Profile(): Uint8Array {
  const tags = [
    ['desc', descriptionTag('Gray Gamma 2.2')],
    ['cprt', textTag('Public domain')],
    ['wtpt', xyzTag(0.9642, 1, 0.8249)],
    ['kTRC', gammaTag(2.2)],
  ] as const;
  const tableSize = 4 + tags.length * 12;
  let dataOffset = 128 + tableSize;
  const records = tags.map(([signature, data]) => {
    dataOffset = align4(dataOffset);
    const record = { signature, data, offset: dataOffset };
    dataOffset += data.length;
    return record;
  });
  const bytes = new Uint8Array(align4(dataOffset));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, bytes.length, false);
  writeSignature(bytes, 4, 'lcms');
  view.setUint32(8, 0x02100000, false);
  writeSignature(bytes, 12, 'mntr');
  writeSignature(bytes, 16, 'GRAY');
  writeSignature(bytes, 20, 'XYZ ');
  const date = [2026, 1, 1, 0, 0, 0];
  date.forEach((value, index) => view.setUint16(24 + index * 2, value, false));
  writeSignature(bytes, 36, 'acsp');
  writeSignature(bytes, 40, 'MSFT');
  view.setUint32(64, 1, false);
  view.setInt32(68, fixed16(0.9642), false);
  view.setInt32(72, fixed16(1), false);
  view.setInt32(76, fixed16(0.8249), false);
  writeSignature(bytes, 80, 'PIS ');
  view.setUint32(128, records.length, false);
  records.forEach((record, index) => {
    const offset = 132 + index * 12;
    writeSignature(bytes, offset, record.signature);
    view.setUint32(offset + 4, record.offset, false);
    view.setUint32(offset + 8, record.data.length, false);
    bytes.set(record.data, record.offset);
  });
  return bytes;
}
