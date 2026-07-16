import type { ProfessionalRenderProgressDetail } from '@/export/professional-render.types';
import { zhCN } from './zh-CN';

export const strings = zhCN;

/** Convert locale-neutral worker progress into the active UI language. */
export const renderProgressMessage = (detail: ProfessionalRenderProgressDetail): string => {
  switch (detail.kind) {
    case 'validation':
      return strings.export.progressValidation;
    case 'resource-loading':
      return strings.export.loadingResources;
    case 'decode-color':
      return strings.export.progressDecodeColor;
    case 'image':
      return strings.export.progressImage(detail.current, detail.total);
    case 'composition':
      return strings.export.progressComposition;
    case 'encoding':
      return strings.export.progressEncoding(detail.format);
    case 'encoding-progress':
      return strings.export.progressEncodingPercent(detail.percent);
    case 'pdf-raster-verification':
      return strings.export.progressPdfRasterVerification;
    case 'binary-verification':
      return strings.export.progressBinaryVerification;
    case 'file-verified':
      return strings.export.progressFileVerified;
    case 'pdf-verified':
      return strings.export.progressPdfVerified;
  }
};
