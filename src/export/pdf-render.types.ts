import type { PdfPageJob, PdfPageResult } from './pdf-encoder';

export interface PdfRenderWorkerApi {
  encode(job: PdfPageJob): Promise<PdfPageResult>;
}
