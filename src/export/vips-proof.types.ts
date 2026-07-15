import type { BrowserImagingCapabilities } from './capabilities';

export interface VipsProofReport {
  capabilities: BrowserImagingCapabilities;
  engine: {
    libvips: string;
    emscripten: string;
  };
  output: {
    byteLength: number;
    width: number;
    height: number;
    bitsPerSample: number[];
    compression: number;
    samplesPerPixel: number;
    resolutionUnit: number;
    ppiX: number;
    ppiY: number;
    iccBytes: number;
  };
}

export interface VipsProofWorkerApi {
  run(): Promise<VipsProofReport>;
}
