import { releaseProxy, transfer, wrap, type Remote } from 'comlink';
import type { PdfPageJob, PdfPageResult } from './pdf-encoder';
import type { PdfRenderWorkerApi } from './pdf-render.types';

/** Lazily create a disposable PDF worker; abort terminates pdf-lib encoding. */
export async function renderPdfPage(job: PdfPageJob, signal?: AbortSignal): Promise<PdfPageResult> {
  if (signal?.aborted === true) throw new DOMException('导出已取消', 'AbortError');
  const worker = new Worker(new URL('./pdf-render.worker.ts', import.meta.url), { type: 'module' });
  const remote: Remote<PdfRenderWorkerApi> = wrap(worker);
  const abort = () => worker.terminate();
  signal?.addEventListener('abort', abort, { once: true });
  try {
    const task = remote.encode(transfer(job, [job.pngBytes.buffer]));
    if (signal === undefined) return await task;
    return await Promise.race([
      task,
      new Promise<never>((_resolve, reject) => {
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('导出已取消', 'AbortError')),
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
