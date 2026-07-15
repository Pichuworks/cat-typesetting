import { releaseProxy, wrap } from 'comlink';
import type { Remote } from 'comlink';
import type { VipsProofReport, VipsProofWorkerApi } from './vips-proof.types';

/** Run the high-bit-depth TIFF proof in a disposable worker. */
export async function runVipsProof(signal?: AbortSignal): Promise<VipsProofReport> {
  const worker = new Worker(new URL('./vips-proof.worker.ts', import.meta.url), { type: 'module' });
  const remote: Remote<VipsProofWorkerApi> = wrap(worker);
  const abort = () => worker.terminate();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    if (signal?.aborted) throw new DOMException('影像引擎检测已取消', 'AbortError');
    const result = remote.run();
    if (signal === undefined) return await result;
    return await Promise.race([
      result,
      new Promise<never>((_resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('影像引擎检测已取消', 'AbortError')),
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
