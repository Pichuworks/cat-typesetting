import type { TiffRandomAccessReader } from '../metadata/tiff-reader';

export interface SyncFileAccess {
  getSize(): number;
  read(buffer: Uint8Array, options: { at: number }): number;
  write(buffer: Uint8Array, options: { at: number }): number;
  truncate(newSize: number): void;
  flush(): void;
  close(): void;
}

/** Callback set required by libtiff's seekable VipsTargetCustom contract. */
export interface SeekableTargetCallbacks {
  onWrite(data: Uint8Array): number;
  onRead(length: number): Uint8Array | undefined;
  onSeek(offset: number, whence: number): number;
  onEnd(): number;
}

/** Adapt a synchronous OPFS file to libvips target callbacks without buffering output. */
export function createSeekableTargetCallbacks(
  handle: SyncFileAccess,
  isCancelled: () => boolean = () => false,
): SeekableTargetCallbacks {
  let position = 0;
  let size = handle.getSize();
  const assertActive = () => {
    if (isCancelled()) throw new DOMException('导出已取消', 'AbortError');
  };
  return {
    onWrite(data) {
      assertActive();
      const written = handle.write(data, { at: position });
      if (!Number.isSafeInteger(written) || written < 0 || written > data.byteLength) {
        throw new Error(`OPFS write returned an invalid byte count: ${written}`);
      }
      position += written;
      size = Math.max(size, position);
      return written;
    },
    onRead(length) {
      assertActive();
      if (!Number.isSafeInteger(length) || length < 0) return undefined;
      const available = Math.min(length, Math.max(0, size - position));
      if (available === 0) return undefined;
      const buffer = new Uint8Array(available);
      const read = handle.read(buffer, { at: position });
      if (!Number.isSafeInteger(read) || read < 0 || read > available) {
        throw new Error(`OPFS read returned an invalid byte count: ${read}`);
      }
      position += read;
      return read === 0 ? undefined : read === buffer.byteLength ? buffer : buffer.slice(0, read);
    },
    onSeek(offset, whence) {
      assertActive();
      const base = whence === 0 ? 0 : whence === 1 ? position : whence === 2 ? size : undefined;
      if (base === undefined) return -1;
      const next = base + offset;
      if (!Number.isSafeInteger(next) || next < 0) return -1;
      position = next;
      return position;
    },
    onEnd() {
      handle.flush();
      return 0;
    },
  };
}

/** Expose bounded synchronous reads for metadata and ICC verification. */
export function syncFileTiffReader(handle: SyncFileAccess): TiffRandomAccessReader {
  const size = handle.getSize();
  return {
    size,
    read(offset, byteLength) {
      const buffer = new Uint8Array(byteLength);
      const read = handle.read(buffer, { at: offset });
      return read === byteLength ? buffer : buffer.slice(0, Math.max(0, read));
    },
  };
}
