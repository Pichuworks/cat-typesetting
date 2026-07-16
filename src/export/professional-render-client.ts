import { proxy, releaseProxy, transfer, wrap, type Remote } from 'comlink';
import type {
  ProfessionalRenderJob,
  ProfessionalRenderProgress,
  ProfessionalRenderResult,
  ProfessionalRenderWorkerResult,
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
  let rendered: ProfessionalRenderWorkerResult;
  try {
    const workerTask: Promise<ProfessionalRenderWorkerResult> = remote.render(
      transfer(job, transferables),
      proxy((progress) => options.onProgress?.(progress)),
    );
    const task =
      options.signal === undefined
        ? workerTask
        : Promise.race([
            workerTask,
            new Promise<never>((_resolve, reject) => {
              options.signal?.addEventListener(
                'abort',
                () => reject(new DOMException('导出已取消', 'AbortError')),
                { once: true },
              );
            }),
          ]);
    rendered = await task;
  } finally {
    options.signal?.removeEventListener('abort', abort);
    remote[releaseProxy]();
    worker.terminate();
  }
  if (rendered.kind === 'file') return rendered;

  const { renderPdfPage } = await import('./pdf-render-client');
  const pdf = await renderPdfPage(
    {
      pngBytes: rendered.bytes,
      widthMm: job.plan.output.widthMm,
      heightMm: job.plan.output.heightMm,
      expectedWidthPx: job.plan.output.widthPx,
      expectedHeightPx: job.plan.output.heightPx,
    },
    options.signal,
  );
  options.onProgress?.({
    stage: 'delivery',
    progress: 1,
    message: 'PDF 物理页面已通过验证',
  });
  return {
    kind: 'file',
    bytes: pdf.bytes,
    mimeType: 'application/pdf',
    extension: 'pdf',
    verification: {
      ...rendered.verification,
      iccBytes: 0,
    },
  };
}
