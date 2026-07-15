export interface BrowserImagingCapabilities {
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  wasmSimd: boolean;
  wasmExceptionHandling: boolean;
  opfs: boolean;
  syncAccessHandle: boolean;
}

const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);

const supportsWasmSimd = () => {
  try {
    return WebAssembly.validate(SIMD_PROBE);
  } catch {
    return false;
  }
};

/** Detect features required by the professional browser imaging path. */
export async function detectBrowserImagingCapabilities(): Promise<BrowserImagingCapabilities> {
  const wasmNamespace = WebAssembly as unknown as Record<string, unknown>;
  const fileHandleConstructor = (
    globalThis as unknown as {
      FileSystemFileHandle?: { prototype: Record<string, unknown> };
    }
  ).FileSystemFileHandle;
  let opfs = false;
  try {
    opfs =
      typeof navigator.storage?.getDirectory === 'function' &&
      Boolean(await navigator.storage.getDirectory());
  } catch {
    opfs = false;
  }

  return {
    crossOriginIsolated: globalThis.crossOriginIsolated === true,
    sharedArrayBuffer: typeof SharedArrayBuffer === 'function',
    wasmSimd: supportsWasmSimd(),
    wasmExceptionHandling:
      typeof wasmNamespace.Exception === 'function' && typeof wasmNamespace.Tag === 'function',
    opfs,
    syncAccessHandle:
      fileHandleConstructor !== undefined &&
      typeof fileHandleConstructor.prototype.createSyncAccessHandle === 'function',
  };
}
