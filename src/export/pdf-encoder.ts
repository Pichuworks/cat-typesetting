import { PDFDocument } from 'pdf-lib';
import { mmToPt } from '@/geometry/units';

export interface PdfPageJob {
  pngBytes: Uint8Array;
  widthMm: number;
  heightMm: number;
  expectedWidthPx: number;
  expectedHeightPx: number;
}

export interface PdfPageResult {
  bytes: Uint8Array;
  pageWidthPt: number;
  pageHeightPt: number;
  embeddedWidthPx: number;
  embeddedHeightPx: number;
}

/** Embed one deterministic sRGB raster on an exact physical PDF page. */
export async function encodePdfPage(job: PdfPageJob): Promise<PdfPageResult> {
  const pageWidthPt = mmToPt(job.widthMm);
  const pageHeightPt = mmToPt(job.heightMm);
  if (!(pageWidthPt > 0) || !(pageHeightPt > 0)) throw new RangeError('PDF page must be positive');

  const document = await PDFDocument.create();
  document.setCreator('Print Imposition Studio');
  document.setProducer('Print Imposition Studio / pdf-lib');
  const raster = await document.embedPng(job.pngBytes);
  if (raster.width !== job.expectedWidthPx || raster.height !== job.expectedHeightPx) {
    throw new Error(
      `PDF raster dimensions do not match RenderPlan: expected ${job.expectedWidthPx} x ${job.expectedHeightPx}, got ${raster.width} x ${raster.height}`,
    );
  }
  const page = document.addPage([pageWidthPt, pageHeightPt]);
  page.drawImage(raster, { x: 0, y: 0, width: pageWidthPt, height: pageHeightPt });
  const bytes = await document.save({ useObjectStreams: false });

  const verified = await PDFDocument.load(bytes);
  if (verified.getPageCount() !== 1) throw new Error('PDF verification expected exactly one page');
  const verifiedPage = verified.getPage(0);
  if (
    Math.abs(verifiedPage.getWidth() - pageWidthPt) > 0.000001 ||
    Math.abs(verifiedPage.getHeight() - pageHeightPt) > 0.000001
  ) {
    throw new Error('PDF physical page verification failed');
  }
  return {
    bytes,
    pageWidthPt,
    pageHeightPt,
    embeddedWidthPx: raster.width,
    embeddedHeightPx: raster.height,
  };
}
