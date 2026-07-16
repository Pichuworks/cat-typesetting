import { afterEach, expect, test, vi } from 'vitest';
import { makeProject } from '../tests/builders';
import { APPLICATION_VERSION } from '../version';

const mocks = vi.hoisted(() => ({
  releaseProxy: Symbol('releaseProxy'),
  write: vi.fn(),
  release: vi.fn(),
  terminate: vi.fn(),
  removeEntry: vi.fn(),
}));

vi.mock('comlink', () => ({
  releaseProxy: mocks.releaseProxy,
  wrap: () => ({ write: mocks.write, [mocks.releaseProxy]: mocks.release }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

test('cooperatively cancels the package worker and removes its OPFS output', async () => {
  vi.stubGlobal(
    'Worker',
    class WorkerStub {
      terminate = mocks.terminate;
    },
  );
  vi.stubGlobal('navigator', {
    storage: {
      getDirectory: () =>
        Promise.resolve({
          removeEntry: mocks.removeEntry.mockResolvedValue(undefined),
        }),
    },
  });
  mocks.write.mockImplementation(
    (job: { cancellationBuffer?: SharedArrayBuffer; opfsOutputName: string }) =>
      new Promise((_resolve, reject) => {
        const cancellation = new Int32Array(job.cancellationBuffer!);
        const poll = setInterval(() => {
          if (Atomics.load(cancellation, 0) === 0) return;
          clearInterval(poll);
          reject(new DOMException('工程包创建已取消', 'AbortError'));
        }, 0);
      }),
  );
  const project = makeProject();
  const controller = new AbortController();
  const { exportProjectPackageFile } = await import('./project-package-export-client');
  const task = exportProjectPackageFile(
    project,
    {
      loadAsset: () => Promise.resolve(new Blob(['asset'])),
      loadProfile: () => Promise.resolve(new Blob(['profile'])),
      loadPreview: () => Promise.resolve(undefined),
    },
    { signal: controller.signal },
  );

  await vi.waitFor(() => expect(mocks.write).toHaveBeenCalledOnce());
  controller.abort();
  await expect(task).rejects.toMatchObject({ name: 'AbortError' });
  const [workerJob] = mocks.write.mock.calls[0] as unknown as [
    { opfsOutputName: string; applicationVersion: string },
  ];
  const outputName = workerJob.opfsOutputName;
  expect(workerJob.applicationVersion).toBe(APPLICATION_VERSION);
  expect(outputName).toMatch(/^print-imposition-package-[0-9a-f-]+\.zip$/i);
  expect(mocks.removeEntry).toHaveBeenCalledWith(outputName);
  expect(mocks.release).toHaveBeenCalledOnce();
  expect(mocks.terminate).toHaveBeenCalledOnce();
});
