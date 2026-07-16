export interface BrowserImagingCapabilities {
  crossOriginIsolated: boolean;
  sharedArrayBuffer: boolean;
  wasmSimd: boolean;
  wasmExceptionHandling: boolean;
  opfs: boolean;
  syncAccessHandle: boolean;
}

export type RequiredImagingCapability =
  | 'cross-origin-isolation'
  | 'shared-array-buffer'
  | 'wasm-simd'
  | 'wasm-exception-handling'
  | 'web-worker'
  | 'blob';

export interface RequiredImagingCapabilityStatus {
  supported: boolean;
  missing: RequiredImagingCapability[];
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

/** Synchronously gate features required before any professional worker can start. */
export function getRequiredImagingCapabilityStatus(): RequiredImagingCapabilityStatus {
  const wasmNamespace =
    typeof WebAssembly === 'object'
      ? (WebAssembly as unknown as Record<string, unknown>)
      : undefined;
  const available: Record<RequiredImagingCapability, boolean> = {
    'cross-origin-isolation': globalThis.crossOriginIsolated === true,
    'shared-array-buffer': typeof SharedArrayBuffer === 'function',
    'wasm-simd': wasmNamespace !== undefined && supportsWasmSimd(),
    'wasm-exception-handling':
      wasmNamespace !== undefined &&
      typeof wasmNamespace.Exception === 'function' &&
      typeof wasmNamespace.Tag === 'function',
    'web-worker': typeof Worker === 'function',
    blob: typeof Blob === 'function',
  };
  const missing = (Object.keys(available) as RequiredImagingCapability[]).filter(
    (key) => !available[key],
  );
  return { supported: missing.length === 0, missing };
}

/** Detect features required by the professional browser imaging path. */
export async function detectBrowserImagingCapabilities(): Promise<BrowserImagingCapabilities> {
  const wasmNamespace =
    typeof WebAssembly === 'object'
      ? (WebAssembly as unknown as Record<string, unknown>)
      : undefined;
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
    wasmSimd: wasmNamespace !== undefined && supportsWasmSimd(),
    wasmExceptionHandling:
      wasmNamespace !== undefined &&
      typeof wasmNamespace.Exception === 'function' &&
      typeof wasmNamespace.Tag === 'function',
    opfs,
    syncAccessHandle:
      fileHandleConstructor !== undefined &&
      typeof fileHandleConstructor.prototype.createSyncAccessHandle === 'function',
  };
}
