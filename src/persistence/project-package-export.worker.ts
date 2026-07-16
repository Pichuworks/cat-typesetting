import { expose } from 'comlink';
import {
  writeProjectPackageStream,
  type ProjectPackageResourceReader,
} from './project-package-stream';
import type {
  ProjectPackageWorkerApi,
  ProjectPackageWorkerJob,
} from './project-package-export.types';

interface SyncFileAccess {
  write(buffer: Uint8Array, options: { at: number }): number;
  truncate(newSize: number): void;
  flush(): void;
  close(): void;
}

const openOutput = async (name: string): Promise<SyncFileAccess | undefined> => {
  if (!/^print-imposition-package-[0-9a-f-]+\.zip$/i.test(name)) return undefined;
  if (typeof navigator.storage?.getDirectory !== 'function') return undefined;
  const root = await navigator.storage.getDirectory();
  const fileHandle = await root.getFileHandle(name, { create: true });
  const createSyncAccessHandle = (
    fileHandle as FileSystemFileHandle & {
      createSyncAccessHandle?: () => Promise<SyncFileAccess>;
    }
  ).createSyncAccessHandle;
  if (typeof createSyncAccessHandle !== 'function') return undefined;
  const handle = await createSyncAccessHandle.call(fileHandle);
  handle.truncate(0);
  return handle;
};

const resourceReader = (job: ProjectPackageWorkerJob): ProjectPackageResourceReader => {
  const assets = new Map(
    job.resources.filter((item) => item.kind === 'asset').map((item) => [item.key, item.blob]),
  );
  const profiles = new Map(
    job.resources.filter((item) => item.kind === 'profile').map((item) => [item.key, item.blob]),
  );
  const previews = new Map(
    job.resources.filter((item) => item.kind === 'preview').map((item) => [item.key, item.blob]),
  );
  return {
    loadAsset: (key) => Promise.resolve(assets.get(key)),
    loadProfile: (key) => Promise.resolve(profiles.get(key)),
    loadPreview: (assetId) => Promise.resolve(previews.get(assetId)),
  };
};

const api: ProjectPackageWorkerApi = {
  async write(job) {
    const cancellation =
      job.cancellationBuffer === undefined ? undefined : new Int32Array(job.cancellationBuffer);
    const isCancelled = () => cancellation !== undefined && Atomics.load(cancellation, 0) !== 0;
    if (isCancelled()) throw new DOMException('工程包创建已取消', 'AbortError');
    const handle = await openOutput(job.opfsOutputName);
    if (handle === undefined) return { kind: 'unsupported' };
    let position = 0;
    try {
      const result = await writeProjectPackageStream(
        job.project,
        resourceReader(job),
        {
          write(chunk) {
            if (isCancelled()) throw new DOMException('工程包创建已取消', 'AbortError');
            let offset = 0;
            while (offset < chunk.byteLength) {
              if (isCancelled()) throw new DOMException('工程包创建已取消', 'AbortError');
              const written = handle.write(chunk.subarray(offset), { at: position });
              if (!Number.isSafeInteger(written) || written <= 0) {
                throw new Error(`OPFS 工程包写入返回无效长度：${written}`);
              }
              offset += written;
              position += written;
            }
          },
        },
        {
          applicationVersion: job.applicationVersion,
          now: new Date(job.createdAt),
          isCancelled,
        },
      );
      if (isCancelled()) throw new DOMException('工程包创建已取消', 'AbortError');
      handle.flush();
      return {
        kind: 'opfs-file',
        opfsName: job.opfsOutputName,
        byteLength: result.byteLength,
      };
    } finally {
      handle.close();
    }
  },
};

expose(api);
