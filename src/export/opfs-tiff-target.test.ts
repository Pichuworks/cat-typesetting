import { expect, test } from 'vitest';
import {
  createSeekableTargetCallbacks,
  syncFileTiffReader,
  type SyncFileAccess,
} from './opfs-tiff-target';

const memoryHandle = () => {
  let bytes = new Uint8Array(0);
  let closed = false;
  const handle: SyncFileAccess = {
    getSize: () => bytes.byteLength,
    read(buffer, { at }) {
      const source = bytes.subarray(at, at + buffer.byteLength);
      buffer.set(source);
      return source.byteLength;
    },
    write(buffer, { at }) {
      const required = at + buffer.byteLength;
      if (required > bytes.byteLength) {
        const grown = new Uint8Array(required);
        grown.set(bytes);
        bytes = grown;
      }
      bytes.set(buffer, at);
      return buffer.byteLength;
    },
    truncate(newSize) {
      bytes = bytes.slice(0, newSize);
    },
    flush() {},
    close() {
      closed = true;
    },
  };
  return { handle, bytes: () => bytes, closed: () => closed };
};

test('implements libtiff write, seek, overwrite, and read semantics', () => {
  const memory = memoryHandle();
  const target = createSeekableTargetCallbacks(memory.handle);
  expect(target.onWrite(new Uint8Array([1, 2, 3, 4]))).toBe(4);
  expect(target.onSeek(-2, 1)).toBe(2);
  expect(target.onWrite(new Uint8Array([8, 9]))).toBe(2);
  expect(target.onSeek(0, 0)).toBe(0);
  expect(target.onRead(4)).toEqual(new Uint8Array([1, 2, 8, 9]));
  expect(target.onSeek(-1, 0)).toBe(-1);
  expect(target.onEnd()).toBe(0);
  expect(memory.bytes()).toEqual(new Uint8Array([1, 2, 8, 9]));
});

test('provides bounded random access without changing target cursor state', () => {
  const memory = memoryHandle();
  memory.handle.write(new Uint8Array([5, 6, 7, 8]), { at: 0 });
  const reader = syncFileTiffReader(memory.handle);
  expect(reader.size).toBe(4);
  expect(reader.read(1, 2)).toEqual(new Uint8Array([6, 7]));
});

test('interrupts target callbacks before another file mutation', () => {
  const memory = memoryHandle();
  let cancelled = false;
  const target = createSeekableTargetCallbacks(memory.handle, () => cancelled);
  target.onWrite(new Uint8Array([1, 2]));
  cancelled = true;
  expect(() => target.onWrite(new Uint8Array([3]))).toThrow('导出已取消');
  expect(memory.bytes()).toEqual(new Uint8Array([1, 2]));
});
