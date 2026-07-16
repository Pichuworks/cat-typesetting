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

/** Progress update emitted by the dedicated render worker. */
export interface ProfessionalRenderProgress {
  stage: ProfessionalRenderStage;
  progress: number;
  message: string;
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
  bytes: Uint8Array;
  mimeType: 'image/jpeg' | 'image/png' | 'image/tiff';
  extension: 'jpg' | 'png' | 'tif';
  verification: ProfessionalRenderVerification;
}

/** Comlink surface implemented by the disposable professional render worker. */
export interface ProfessionalRenderWorkerApi {
  render(
    job: ProfessionalRenderJob,
    onProgress: (progress: ProfessionalRenderProgress) => void,
  ): Promise<ProfessionalRenderResult>;
}
