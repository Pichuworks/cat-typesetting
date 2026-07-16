import { releaseProxy, wrap, type Remote } from 'comlink';
import type { ProjectDocument } from '@/domain/project';
import { ProjectDocumentSchema } from '@/domain/project';
import { APPLICATION_VERSION } from '../version';
import { exportProjectPackage } from './project-package';
import type {
  ProjectPackageExportResult,
  ProjectPackageWorkerApi,
  ProjectPackageWorkerResource,
} from './project-package-export.types';
import type { ProjectPackageResourceReader } from './project-package-stream';

const requireBlob = (blob: Blob | undefined, label: string) => {
  if (blob === undefined) throw new Error(`工程包缺少本地资源：${label}`);
  return blob;
};

const collectWorkerResources = async (
  project: ProjectDocument,
  reader: ProjectPackageResourceReader,
  signal?: AbortSignal,
): Promise<ProjectPackageWorkerResource[]> => {
  const assertActive = () => {
    if (signal?.aborted === true) throw new DOMException('工程包创建已取消', 'AbortError');
  };
  const resources: ProjectPackageWorkerResource[] = [];
  for (const asset of project.assets) {
    assertActive();
    if (asset.relinkState !== 'linked') throw new Error(`资源需要重新链接：${asset.name}`);
    resources.push({
      kind: 'asset',
      key: asset.blobKey,
      blob: requireBlob(await reader.loadAsset(asset.blobKey), asset.name),
    });
    const preview = await reader.loadPreview(asset.id);
    assertActive();
    if (preview !== undefined) resources.push({ kind: 'preview', key: asset.id, blob: preview });
  }
  for (const profile of project.profiles) {
    assertActive();
    if (profile.relinkState !== 'linked') throw new Error(`ICC 需要重新链接：${profile.name}`);
    resources.push({
      kind: 'profile',
      key: profile.blobKey,
      blob: requireBlob(await reader.loadProfile(profile.blobKey), profile.name),
    });
  }
  assertActive();
  return resources;
};

const delay = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
const signalAborted = (signal: AbortSignal | undefined) => signal?.aborted === true;

const removeOpfsPackage = async (name: string) => {
  if (typeof navigator.storage?.getDirectory !== 'function') return;
  for (const delayMs of [0, 100, 500, 1000, 2500, 5000]) {
    if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry(name);
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'NotFoundError') return;
    }
  }
};

/** Prefer a worker-streamed OPFS package while retaining a bounded compatibility path. */
export async function exportProjectPackageFile(
  input: ProjectDocument,
  resources: ProjectPackageResourceReader,
  options: { now?: Date; applicationVersion?: string; signal?: AbortSignal } = {},
): Promise<ProjectPackageExportResult> {
  if (options.signal?.aborted === true) throw new DOMException('工程包创建已取消', 'AbortError');
  const project = ProjectDocumentSchema.parse(input);
  const opfsOutputName = `print-imposition-package-${crypto.randomUUID()}.zip`;
  const worker = new Worker(new URL('./project-package-export.worker.ts', import.meta.url), {
    type: 'module',
  });
  const remote: Remote<ProjectPackageWorkerApi> = wrap(worker);
  const cancellationBuffer =
    typeof SharedArrayBuffer === 'function'
      ? new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)
      : undefined;
  const cancellation =
    cancellationBuffer === undefined ? undefined : new Int32Array(cancellationBuffer);
  const abort = () => {
    if (cancellation === undefined) worker.terminate();
    else Atomics.store(cancellation, 0, 1);
  };
  options.signal?.addEventListener('abort', abort, { once: true });
  let completed = false;
  let workerTask: Promise<Awaited<ReturnType<ProjectPackageWorkerApi['write']>>> | undefined;
  try {
    workerTask = remote.write({
      project,
      resources: await collectWorkerResources(project, resources, options.signal),
      opfsOutputName,
      applicationVersion: options.applicationVersion ?? APPLICATION_VERSION,
      createdAt: (options.now ?? new Date()).toISOString(),
      ...(cancellationBuffer !== undefined && { cancellationBuffer }),
    });
    const result = await (options.signal === undefined
      ? workerTask
      : Promise.race([
          workerTask,
          new Promise<never>((_resolve, reject) => {
            options.signal?.addEventListener(
              'abort',
              () => reject(new DOMException('工程包创建已取消', 'AbortError')),
              { once: true },
            );
          }),
        ]));
    if (result.kind === 'unsupported') {
      const blob = await exportProjectPackage(project, resources, options);
      completed = true;
      await removeOpfsPackage(opfsOutputName);
      return { blob, byteLength: blob.size, storage: 'memory' };
    }
    if (result.opfsName === undefined || result.byteLength === undefined) {
      throw new Error('OPFS 工程包 Worker 返回结果不完整');
    }
    const opfsName = result.opfsName;
    const root = await navigator.storage.getDirectory();
    const file = await (await root.getFileHandle(opfsName)).getFile();
    if (file.size !== result.byteLength) {
      throw new Error(
        `OPFS 工程包长度验证失败：期望 ${result.byteLength} bytes，实际 ${file.size} bytes。`,
      );
    }
    completed = true;
    return {
      blob: file,
      byteLength: file.size,
      storage: 'opfs',
      dispose: () => removeOpfsPackage(opfsName),
    };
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
    if (!completed) await removeOpfsPackage(opfsOutputName);
  }
}
