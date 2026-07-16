import type { RenderPlan } from '@/rendering';

/** Named stages exposed to the export progress UI. */
export type ProfessionalRenderStage =
  | 'validation'
  | 'resource-loading'
  | 'decode-color'
  | 'composition'
  | 'encoding'
  | 'verification'
  | 'delivery';

/** Locale-neutral progress facts emitted across the worker boundary. */
export type ProfessionalRenderProgressDetail =
  | { kind: 'validation' }
  | { kind: 'resource-loading' }
  | { kind: 'decode-color' }
  | { kind: 'image'; current: number; total: number }
  | { kind: 'composition' }
  | { kind: 'encoding'; format: RenderPlan['output']['format'] }
  | { kind: 'encoding-progress'; percent: number }
  | { kind: 'pdf-raster-verification' }
  | { kind: 'binary-verification' }
  | { kind: 'file-verified' }
  | { kind: 'pdf-verified' };

/** Progress update emitted by the dedicated render worker. */
export interface ProfessionalRenderProgress {
  stage: ProfessionalRenderStage;
  progress: number;
  detail: ProfessionalRenderProgressDetail;
}

/** One byte-identical original or ICC resource transferred to the worker. */
export interface RenderBinaryResource {
  id: string;
  bytes: Uint8Array;
}

/** Complete immutable worker job with no runtime URLs or DOM objects. */
export interface ProfessionalRenderJob {
  plan: RenderPlan;
  assets: RenderBinaryResource[];
  profiles: RenderBinaryResource[];
  /** Main-thread-owned temporary OPFS name, enabling cleanup after cancellation. */
  opfsOutputName?: string;
  /** Shared atomic flag checked inside synchronous libtiff target callbacks. */
  cancellationBuffer?: SharedArrayBuffer;
}

/** Verification facts returned with successfully encoded bytes. */
export interface ProfessionalRenderVerification {
  widthPx: number;
  heightPx: number;
  ppiX: number;
  ppiY: number;
  bitsPerSample: number[];
  colorModel: 'rgb';
  iccBytes: number;
}

/** Encoded output returned only after independent metadata verification. */
export interface ProfessionalRenderResult {
  kind: 'file';
  blob: Blob;
  byteLength: number;
  storage: 'memory' | 'opfs';
  mimeType: 'image/jpeg' | 'image/png' | 'image/tiff' | 'application/pdf';
  extension: 'jpg' | 'png' | 'tif' | 'pdf';
  verification: ProfessionalRenderVerification;
  /** Release temporary storage after the browser has consumed the download Blob. */
  dispose?: () => Promise<void>;
}

/** Internal verified sRGB raster returned before lazy PDF page wrapping. */
export interface ProfessionalPdfRasterResult {
  kind: 'pdf-raster';
  bytes: Uint8Array;
  verification: ProfessionalRenderVerification;
}

export interface ProfessionalMemoryFileResult {
  kind: 'memory-file';
  bytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png' | 'image/tiff';
  extension: 'jpg' | 'png' | 'tif';
  verification: ProfessionalRenderVerification;
}

export interface ProfessionalOpfsFileResult {
  kind: 'opfs-file';
  opfsName: string;
  byteLength: number;
  mimeType: 'image/tiff';
  extension: 'tif';
  verification: ProfessionalRenderVerification;
}

export type ProfessionalRenderWorkerResult =
  ProfessionalMemoryFileResult | ProfessionalOpfsFileResult | ProfessionalPdfRasterResult;

/** Comlink surface implemented by the disposable professional render worker. */
export interface ProfessionalRenderWorkerApi {
  render(
    job: ProfessionalRenderJob,
    onProgress: (progress: ProfessionalRenderProgress) => void,
  ): Promise<ProfessionalRenderWorkerResult>;
}
