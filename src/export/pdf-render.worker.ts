import { expose, transfer } from 'comlink';
import { encodePdfPage } from './pdf-encoder';
import type { PdfRenderWorkerApi } from './pdf-render.types';

const api: PdfRenderWorkerApi = {
  async encode(job) {
    const result = await encodePdfPage(job);
    return transfer(result, [result.bytes.buffer]);
  },
};

expose(api);
