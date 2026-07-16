import { releaseProxy, transfer, wrap, type Remote } from 'comlink';
import type {
  IccProfileValidationResult,
  IccProfileValidationWorkerApi,
} from './icc-profile-validation.types';

/** Validate one ICC in a disposable worker so a failed profile cannot poison later exports. */
export async function validateIccProfile(
  input: Uint8Array,
  signal?: AbortSignal,
): Promise<IccProfileValidationResult> {
  const worker = new Worker(new URL('./icc-profile-validation.worker.ts', import.meta.url), {
    type: 'module',
  });
  const remote: Remote<IccProfileValidationWorkerApi> = wrap(worker);
  const abort = () => worker.terminate();
  signal?.addEventListener('abort', abort, { once: true });
  const bytes = input.slice();
  try {
    if (signal?.aborted) throw new DOMException('ICC 验证已取消', 'AbortError');
    const result = remote.validate(transfer(bytes, [bytes.buffer]));
    if (signal === undefined) return await result;
    return await Promise.race([
      result,
      new Promise<never>((_resolve, reject) =>
        signal.addEventListener(
          'abort',
          () => reject(new DOMException('ICC 验证已取消', 'AbortError')),
          { once: true },
        ),
      ),
    ]);
  } finally {
    signal?.removeEventListener('abort', abort);
    remote[releaseProxy]();
    worker.terminate();
  }
}
