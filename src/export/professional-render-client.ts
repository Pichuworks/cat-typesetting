import { proxy, releaseProxy, transfer, wrap, type Remote } from 'comlink';
import type {
  ProfessionalRenderJob,
  ProfessionalRenderProgress,
  ProfessionalRenderResult,
  ProfessionalRenderWorkerApi,
} from './professional-render.types';

export interface ProfessionalRenderOptions {
  signal?: AbortSignal;
  onProgress?: (progress: ProfessionalRenderProgress) => void;
}

/** Run one export in a disposable worker; aborting terminates native WASM immediately. */
export async function renderProfessionalFile(
  job: ProfessionalRenderJob,
  options: ProfessionalRenderOptions = {},
): Promise<ProfessionalRenderResult> {
  if (options.signal?.aborted === true) throw new DOMException('导出已取消', 'AbortError');
  const worker = new Worker(new URL('./professional-render.worker.ts', import.meta.url), {
    type: 'module',
  });
  const remote: Remote<ProfessionalRenderWorkerApi> = wrap(worker);
  const abort = () => worker.terminate();
  options.signal?.addEventListener('abort', abort, { once: true });
  const transferables = [
    ...job.assets.map((resource) => resource.bytes.buffer),
    ...job.profiles.map((resource) => resource.bytes.buffer),
  ];
  try {
    const task = remote.render(
      transfer(job, transferables),
      proxy((progress) => options.onProgress?.(progress)),
    );
    if (options.signal === undefined) return await task;
    return await Promise.race([
      task,
      new Promise<never>((_resolve, reject) => {
        options.signal?.addEventListener(
          'abort',
          () => reject(new DOMException('导出已取消', 'AbortError')),
          { once: true },
        );
      }),
    ]);
  } finally {
    options.signal?.removeEventListener('abort', abort);
    remote[releaseProxy]();
    worker.terminate();
  }
}
