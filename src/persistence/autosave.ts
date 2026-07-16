import type { ProjectDocument } from '@/domain/project';
import { ProjectDocumentSchema } from '@/domain/project';

export class PersistenceError extends Error {
  readonly code: 'AUTOSAVE_FAILED';

  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'PersistenceError';
    this.code = 'AUTOSAVE_FAILED';
  }
}

export interface ProjectAutosaveOptions {
  save(project: ProjectDocument): Promise<void>;
  delayMs?: number;
  onError?(error: PersistenceError): void;
}

export interface ProjectAutosave {
  schedule(project: ProjectDocument): void;
  flush(): Promise<void>;
  cancel(): void;
  isPending(): boolean;
}

/** Minimal event target used to bind browser persistence lifecycle signals. */
export interface AutosaveLifecycleEventTarget {
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

/** Visibility source whose hidden state indicates that pending work should flush. */
export interface AutosaveVisibilityTarget extends AutosaveLifecycleEventTarget {
  readonly visibilityState: DocumentVisibilityState;
}

/** Injectable browser lifecycle sources for production binding and deterministic tests. */
export interface ProjectAutosaveLifecycleSources {
  visibility: AutosaveVisibilityTarget;
  page: AutosaveLifecycleEventTarget;
}

/** Create a trailing autosave queue with explicit flush and cancellation. */
export function createProjectAutosave(options: ProjectAutosaveOptions): ProjectAutosave {
  const delayMs = options.delayMs ?? 750;
  if (!Number.isFinite(delayMs) || delayMs < 0)
    throw new RangeError('Autosave delay must be non-negative');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: ProjectDocument | undefined;
  let inFlight: Promise<void> | undefined;

  const cancelTimer = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  const flush = async () => {
    cancelTimer();
    const project = pending;
    pending = undefined;
    if (project === undefined) {
      await inFlight;
      return;
    }
    const previous = inFlight;
    const operation = (async () => {
      await previous?.catch(() => undefined);
      try {
        await options.save(project);
      } catch (cause) {
        const error = new PersistenceError('自动保存失败，内存中的项目未被修改。', {
          cause,
        });
        options.onError?.(error);
        throw error;
      }
    })();
    inFlight = operation;
    try {
      await operation;
    } finally {
      if (inFlight === operation) inFlight = undefined;
    }
  };

  return {
    schedule(project) {
      pending = ProjectDocumentSchema.parse(project);
      cancelTimer();
      timer = setTimeout(() => {
        void flush().catch(() => undefined);
      }, delayMs);
    },
    flush,
    cancel() {
      cancelTimer();
      pending = undefined;
    },
    isPending: () => pending !== undefined || inFlight !== undefined,
  };
}

/** Start a pending IndexedDB save before the browser backgrounds or leaves the page. */
export function bindProjectAutosaveToPageLifecycle(
  autosave: ProjectAutosave,
  sources: ProjectAutosaveLifecycleSources = { visibility: document, page: window },
): () => void {
  const flushPending = () => {
    if (autosave.isPending()) void autosave.flush().catch(() => undefined);
  };
  const onVisibilityChange = () => {
    if (sources.visibility.visibilityState === 'hidden') flushPending();
  };

  sources.visibility.addEventListener('visibilitychange', onVisibilityChange);
  sources.page.addEventListener('pagehide', flushPending);
  return () => {
    sources.visibility.removeEventListener('visibilitychange', onVisibilityChange);
    sources.page.removeEventListener('pagehide', flushPending);
  };
}
