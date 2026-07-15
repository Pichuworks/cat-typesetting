import { releaseProxy, wrap, type Remote } from 'comlink';
import type { PreviewWorkerApi, RasterInspection } from './preview.types';

/** Inspect and preview a local raster in a disposable libvips worker. */
export async function inspectRaster(blob: Blob, signal?: AbortSignal): Promise<RasterInspection> {
  const worker = new Worker(new URL('./preview-worker.ts', import.meta.url), { type: 'module' });
  const remote: Remote<PreviewWorkerApi> = wrap(worker);
  const abort = () => worker.terminate();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    if (signal?.aborted) throw new DOMException('资源导入已取消', 'AbortError');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const result = remote.inspect(bytes);
    if (signal === undefined) return await result;
    return await Promise.race([
      result,
      new Promise<never>((_resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('资源导入已取消', 'AbortError')),
          { once: true },
        );
      }),
    ]);
  } finally {
    signal?.removeEventListener('abort', abort);
    remote[releaseProxy]();
    worker.terminate();
  }
}
