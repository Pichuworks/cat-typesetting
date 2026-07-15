import Vips from 'wasm-vips';
import vipsWasmUrl from 'wasm-vips/vips.wasm?url';

export type VipsModule = Awaited<ReturnType<typeof Vips>>;

let modulePromise: Promise<VipsModule> | undefined;

/** Load the core libvips WASM module without optional HEIF/JXL side modules. */
export function loadVips(): Promise<VipsModule> {
  modulePromise ??= Vips({
    dynamicLibraries: [],
    locateFile: (filename) => (filename.endsWith('vips.wasm') ? vipsWasmUrl : filename),
  }).then((vips) => {
    // The export worker is already isolated; one vips evaluation thread avoids nested worker startup issues.
    vips.concurrency(1);
    return vips;
  });
  return modulePromise;
}
