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

const signalAborted = (signal: AbortSignal | undefined) => signal?.aborted === true;
const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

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
  const cancellationBuffer =
    job.plan.output.encoder.format === 'tiff' && typeof SharedArrayBuffer === 'function'
      ? new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)
      : undefined;
  const cancellation =
    cancellationBuffer === undefined ? undefined : new Int32Array(cancellationBuffer);
  const abort = () => {
    if (cancellation === undefined) worker.terminate();
    else Atomics.store(cancellation, 0, 1);
  };
  options.signal?.addEventListener('abort', abort, { once: true });
  const transferables = [
    ...job.assets.map((resource) => resource.bytes.buffer),
    ...job.profiles.map((resource) => resource.bytes.buffer),
  ];
  const opfsOutputName =
    job.plan.output.encoder.format === 'tiff'
      ? `print-imposition-${crypto.randomUUID()}.tif`
      : undefined;
  const workerJob: ProfessionalRenderJob = {
    ...job,
    ...(opfsOutputName !== undefined && { opfsOutputName }),
    ...(cancellationBuffer !== undefined && { cancellationBuffer }),
  };
  let rendered: ProfessionalRenderWorkerResult | undefined;
  let workerTask: Promise<ProfessionalRenderWorkerResult> | undefined;
  try {
    workerTask = remote.render(
      transfer(workerJob, transferables),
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
    if (signalAborted(options.signal) && cancellation !== undefined && workerTask !== undefined) {
      await Promise.race([
        workerTask.then(
          () => undefined,
          () => undefined,
        ),
        delay(2000),
      ]);
    }
    remote[releaseProxy]();
    worker.terminate();
    if (opfsOutputName !== undefined && rendered?.kind !== 'opfs-file') {
      await removeOpfsOutput(opfsOutputName);
    }
  }
  if (rendered === undefined) throw new Error('专业导出 Worker 未返回结果');
  if (rendered.kind === 'memory-file') {
    return {
      kind: 'file',
      blob: new Blob([rendered.bytes.slice().buffer], { type: rendered.mimeType }),
      byteLength: rendered.bytes.byteLength,
      storage: 'memory',
      mimeType: rendered.mimeType,
      extension: rendered.extension,
      verification: rendered.verification,
    };
  }
  if (rendered.kind === 'opfs-file') {
    try {
      const root = await navigator.storage.getDirectory();
      const handle = await root.getFileHandle(rendered.opfsName);
      const file = await handle.getFile();
      if (file.size !== rendered.byteLength) {
        throw new Error(
          `OPFS 导出长度验证失败：期望 ${rendered.byteLength} bytes，实际 ${file.size} bytes。`,
        );
      }
      return {
        kind: 'file',
        blob: file,
        byteLength: file.size,
        storage: 'opfs',
        mimeType: rendered.mimeType,
        extension: rendered.extension,
        verification: rendered.verification,
        dispose: () => removeOpfsOutput(rendered.opfsName),
      };
    } catch (error) {
      await removeOpfsOutput(rendered.opfsName);
      throw error;
    }
  }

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
    detail: { kind: 'pdf-verified' },
  });
  return {
    kind: 'file',
    blob: new Blob([pdf.bytes.slice().buffer], { type: 'application/pdf' }),
    byteLength: pdf.bytes.byteLength,
    storage: 'memory',
    mimeType: 'application/pdf',
    extension: 'pdf',
    verification: {
      ...rendered.verification,
      iccBytes: 0,
    },
  };
}

const removeOpfsOutput = async (name: string) => {
  for (const delayMs of [0, 100, 500, 1000, 2500, 5000, 10_000]) {
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(name);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotFoundError') return;
    }
  }
  // OPFS is an optimization; cleanup failure must not replace export or cancellation diagnostics.
};
