import { afterEach, expect, test, vi } from 'vitest';
import { getRequiredImagingCapabilityStatus } from './capabilities';

afterEach(() => vi.unstubAllGlobals());

test('reports every missing professional encoding prerequisite without throwing', () => {
  vi.stubGlobal('crossOriginIsolated', false);
  vi.stubGlobal('SharedArrayBuffer', undefined);
  vi.stubGlobal('WebAssembly', undefined);
  vi.stubGlobal('Worker', undefined);
  vi.stubGlobal('Blob', undefined);

  expect(getRequiredImagingCapabilityStatus()).toEqual({
    supported: false,
    missing: [
      'cross-origin-isolation',
      'shared-array-buffer',
      'wasm-simd',
      'wasm-exception-handling',
      'web-worker',
      'blob',
    ],
  });
});

test('accepts a browser exposing all synchronous professional prerequisites', () => {
  vi.stubGlobal('crossOriginIsolated', true);
  vi.stubGlobal('SharedArrayBuffer', class SharedArrayBufferStub {});
  vi.stubGlobal('WebAssembly', {
    validate: () => true,
    Exception: class WebAssemblyExceptionStub {},
    Tag: class WebAssemblyTagStub {},
  });
  vi.stubGlobal('Worker', class WorkerStub {});
  vi.stubGlobal('Blob', class BlobStub {});

  expect(getRequiredImagingCapabilityStatus()).toEqual({ supported: true, missing: [] });
});
