import type { RectMm } from '@/domain/common';
import { PrintConditionProfileSchema, type PrintConditionProfile } from '@/domain/print-profile';
import { getPaperBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { mmToPt } from '@/geometry/units';

/** One physical vector line in Paper-global millimetres. */
export interface CalibrationLineMm {
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
  strokeMm: number;
  tone: 'primary' | 'secondary';
  kind: 'boundary' | 'crosshair' | 'reference' | 'tick';
}

/** One fitted ASCII annotation whose baseline uses Paper-global millimetres. */
export interface CalibrationTextMm {
  text: string;
  xMm: number;
  baselineYMm: number;
  fontSizePt: number;
  maxWidthMm: number;
  weight: 'regular' | 'bold';
}

/** Endpoint geometry for one measurable reference baseline. */
export interface CalibrationReferenceMm {
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
  lengthMm: number;
}

/** Deterministic vector geometry for one uncalibrated printer measurement sheet. */
export interface CalibrationSheetPlan {
  paperBoxMm: RectMm;
  printableBoxMm: RectMm;
  originReferenceMm: { xMm: number; yMm: number };
  referenceLengthMm: number;
  horizontalReferenceMm: CalibrationReferenceMm;
  verticalReferenceMm: CalibrationReferenceMm;
  lines: CalibrationLineMm[];
  texts: CalibrationTextMm[];
}

/** Verified calibration PDF bytes and their authoritative physical plan. */
export interface CalibrationPdfResult {
  bytes: Uint8Array;
  plan: CalibrationSheetPlan;
  pageWidthPt: number;
  pageHeightPt: number;
}

const STANDARD_REFERENCE_LENGTHS_MM = [100, 50, 20, 10, 5, 2, 1] as const;

const selectReferenceLength = (availableMm: number) =>
  STANDARD_REFERENCE_LENGTHS_MM.find((lengthMm) => lengthMm <= availableMm) ?? availableMm;

const formatMm = (value: number) => value.toFixed(2);

const addRectLines = (
  lines: CalibrationLineMm[],
  rect: RectMm,
  strokeMm: number,
  tone: CalibrationLineMm['tone'],
  kind: CalibrationLineMm['kind'],
) => {
  const right = rect.x + rect.width;
  const bottom = rect.y + rect.height;
  lines.push(
    { x1Mm: rect.x, y1Mm: rect.y, x2Mm: right, y2Mm: rect.y, strokeMm, tone, kind },
    { x1Mm: right, y1Mm: rect.y, x2Mm: right, y2Mm: bottom, strokeMm, tone, kind },
    { x1Mm: right, y1Mm: bottom, x2Mm: rect.x, y2Mm: bottom, strokeMm, tone, kind },
    { x1Mm: rect.x, y1Mm: bottom, x2Mm: rect.x, y2Mm: rect.y, strokeMm, tone, kind },
  );
};

const addCrosshair = (lines: CalibrationLineMm[], xMm: number, yMm: number, radiusMm: number) => {
  lines.push(
    {
      x1Mm: xMm - radiusMm,
      y1Mm: yMm,
      x2Mm: xMm + radiusMm,
      y2Mm: yMm,
      strokeMm: 0.18,
      tone: 'primary',
      kind: 'crosshair',
    },
    {
      x1Mm: xMm,
      y1Mm: yMm - radiusMm,
      x2Mm: xMm,
      y2Mm: yMm + radiusMm,
      strokeMm: 0.18,
      tone: 'primary',
      kind: 'crosshair',
    },
  );
};

const addReferenceTicks = (
  lines: CalibrationLineMm[],
  reference: CalibrationReferenceMm,
  majorTickMm: number,
  minorTickMm: number,
) => {
  const horizontal = reference.y1Mm === reference.y2Mm;
  const stepMm = reference.lengthMm >= 10 ? 1 : reference.lengthMm / 10;
  const majorEvery = reference.lengthMm >= 20 ? 10 : reference.lengthMm / 2;
  const tickCount = Math.round(reference.lengthMm / stepMm);
  for (let index = 0; index <= tickCount; index += 1) {
    const distanceMm = Math.min(reference.lengthMm, index * stepMm);
    const major =
      index === 0 ||
      index === tickCount ||
      Math.abs(distanceMm / majorEvery - Math.round(distanceMm / majorEvery)) < 0.000001;
    const tickMm = major ? majorTickMm : minorTickMm;
    if (horizontal) {
      const xMm = reference.x1Mm + distanceMm;
      lines.push({
        x1Mm: xMm,
        y1Mm: reference.y1Mm - tickMm,
        x2Mm: xMm,
        y2Mm: reference.y1Mm + tickMm,
        strokeMm: major ? 0.18 : 0.1,
        tone: major ? 'primary' : 'secondary',
        kind: 'tick',
      });
    } else {
      const yMm = reference.y1Mm + distanceMm;
      lines.push({
        x1Mm: reference.x1Mm - tickMm,
        y1Mm: yMm,
        x2Mm: reference.x1Mm + tickMm,
        y2Mm: yMm,
        strokeMm: major ? 0.18 : 0.1,
        tone: major ? 'primary' : 'secondary',
        kind: 'tick',
      });
    }
  }
};

/** Build all calibration marks in Paper-global millimetres. */
export function createCalibrationSheetPlan(
  inputProfile: PrintConditionProfile,
): CalibrationSheetPlan {
  const profile = PrintConditionProfileSchema.parse(inputProfile);
  const paperBoxMm = getPaperBoxMm(profile);
  const printableBoxMm = getPrintableBoxMm(profile);
  const shortEdgeMm = Math.min(printableBoxMm.width, printableBoxMm.height);
  const longEdgeMm = Math.max(printableBoxMm.width, printableBoxMm.height);
  if (shortEdgeMm < 50 || longEdgeMm < 60) {
    throw new RangeError('Calibration PDF requires a Printable Box of at least 50 x 60 mm');
  }
  const safeInsetMm = Math.min(8, printableBoxMm.width * 0.12, printableBoxMm.height * 0.12);
  const availableReferenceMm = Math.min(
    printableBoxMm.width - safeInsetMm * 2,
    printableBoxMm.height - safeInsetMm * 2,
  );
  const referenceLengthMm = selectReferenceLength(availableReferenceMm);
  if (!(referenceLengthMm > 0)) throw new RangeError('Calibration reference must be positive');

  const centerX = printableBoxMm.x + printableBoxMm.width / 2;
  const centerY = printableBoxMm.y + printableBoxMm.height / 2;
  const horizontalY = centerY - Math.min(20, printableBoxMm.height * 0.08);
  const verticalX = centerX + Math.min(20, printableBoxMm.width * 0.1);
  const horizontalReferenceMm: CalibrationReferenceMm = {
    x1Mm: centerX - referenceLengthMm / 2,
    y1Mm: horizontalY,
    x2Mm: centerX + referenceLengthMm / 2,
    y2Mm: horizontalY,
    lengthMm: referenceLengthMm,
  };
  const verticalReferenceMm: CalibrationReferenceMm = {
    x1Mm: verticalX,
    y1Mm: centerY - referenceLengthMm / 2,
    x2Mm: verticalX,
    y2Mm: centerY + referenceLengthMm / 2,
    lengthMm: referenceLengthMm,
  };

  const lines: CalibrationLineMm[] = [];
  const boundaryInsetMm = Math.min(0.5, printableBoxMm.width / 20, printableBoxMm.height / 20);
  addRectLines(
    lines,
    {
      x: printableBoxMm.x + boundaryInsetMm,
      y: printableBoxMm.y + boundaryInsetMm,
      width: printableBoxMm.width - boundaryInsetMm * 2,
      height: printableBoxMm.height - boundaryInsetMm * 2,
    },
    0.12,
    'secondary',
    'boundary',
  );

  const crossRadiusMm = Math.min(3, safeInsetMm / 2);
  const crossInsetMm = Math.max(crossRadiusMm, safeInsetMm / 2);
  const left = printableBoxMm.x + crossInsetMm;
  const right = printableBoxMm.x + printableBoxMm.width - crossInsetMm;
  const top = printableBoxMm.y + crossInsetMm;
  const bottom = printableBoxMm.y + printableBoxMm.height - crossInsetMm;
  const originReferenceMm = { xMm: left, yMm: top };
  addCrosshair(lines, left, top, crossRadiusMm);
  addCrosshair(lines, right, top, crossRadiusMm);
  addCrosshair(lines, left, bottom, crossRadiusMm);
  addCrosshair(lines, right, bottom, crossRadiusMm);
  addCrosshair(lines, centerX, centerY, crossRadiusMm);

  lines.push(
    {
      ...horizontalReferenceMm,
      strokeMm: 0.28,
      tone: 'primary',
      kind: 'reference',
    },
    {
      ...verticalReferenceMm,
      strokeMm: 0.28,
      tone: 'primary',
      kind: 'reference',
    },
  );
  const majorTickMm = Math.min(3, safeInsetMm * 0.45);
  const minorTickMm = majorTickMm / 2;
  addReferenceTicks(lines, horizontalReferenceMm, majorTickMm, minorTickMm);
  addReferenceTicks(lines, verticalReferenceMm, majorTickMm, minorTickMm);

  const textX = printableBoxMm.x + safeInsetMm;
  const textWidth = printableBoxMm.width - safeInsetMm * 2;
  const texts: CalibrationTextMm[] = [
    {
      text: 'PRINT CALIBRATION - ACTUAL SIZE 100%',
      xMm: textX,
      baselineYMm: printableBoxMm.y + safeInsetMm,
      fontSizePt: 9,
      maxWidthMm: textWidth,
      weight: 'bold',
    },
    {
      text: `PAPER ${formatMm(paperBoxMm.width)} x ${formatMm(paperBoxMm.height)} mm`,
      xMm: textX,
      baselineYMm: printableBoxMm.y + safeInsetMm + 4,
      fontSizePt: 7,
      maxWidthMm: textWidth,
      weight: 'regular',
    },
    {
      text: `PRINTABLE ${formatMm(printableBoxMm.width)} x ${formatMm(printableBoxMm.height)} mm AT X ${formatMm(printableBoxMm.x)} / Y ${formatMm(printableBoxMm.y)}`,
      xMm: textX,
      baselineYMm: printableBoxMm.y + safeInsetMm + 8,
      fontSizePt: 7,
      maxWidthMm: textWidth,
      weight: 'regular',
    },
    {
      text: `TOP-LEFT CROSS EXPECTED AT X ${formatMm(originReferenceMm.xMm)} / Y ${formatMm(originReferenceMm.yMm)} mm FROM PAPER EDGES`,
      xMm: textX,
      baselineYMm: printableBoxMm.y + safeInsetMm + 12,
      fontSizePt: 7,
      maxWidthMm: textWidth,
      weight: 'regular',
    },
    {
      text: `${formatMm(referenceLengthMm)} mm HORIZONTAL REFERENCE`,
      xMm: horizontalReferenceMm.x1Mm,
      baselineYMm: horizontalReferenceMm.y1Mm - majorTickMm - 2,
      fontSizePt: 7,
      maxWidthMm: referenceLengthMm,
      weight: 'bold',
    },
    {
      text: `${formatMm(referenceLengthMm)} mm VERTICAL REFERENCE`,
      xMm: verticalReferenceMm.x1Mm + majorTickMm + 2,
      baselineYMm: verticalReferenceMm.y1Mm + 4,
      fontSizePt: 7,
      maxWidthMm: Math.max(
        safeInsetMm,
        printableBoxMm.x + printableBoxMm.width - verticalReferenceMm.x1Mm - majorTickMm - 4,
      ),
      weight: 'bold',
    },
    {
      text: 'MEASURE FROM PAPER EDGES AND BETWEEN REFERENCE ENDPOINTS',
      xMm: textX,
      baselineYMm: printableBoxMm.y + printableBoxMm.height - safeInsetMm - 4,
      fontSizePt: 7,
      maxWidthMm: textWidth,
      weight: 'regular',
    },
    {
      text: 'ENTER OFFSET X/Y AND SCALE X/Y IN PRINT IMPOSITION STUDIO',
      xMm: textX,
      baselineYMm: printableBoxMm.y + printableBoxMm.height - safeInsetMm,
      fontSizePt: 7,
      maxWidthMm: textWidth,
      weight: 'regular',
    },
  ];

  return {
    paperBoxMm,
    printableBoxMm,
    originReferenceMm,
    referenceLengthMm,
    horizontalReferenceMm,
    verticalReferenceMm,
    lines,
    texts,
  };
}

/** Encode and independently re-open an exact full-sheet calibration PDF. */
export async function generateCalibrationPdf(
  profile: PrintConditionProfile,
): Promise<CalibrationPdfResult> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const plan = createCalibrationSheetPlan(profile);
  const pageWidthPt = mmToPt(plan.paperBoxMm.width);
  const pageHeightPt = mmToPt(plan.paperBoxMm.height);
  const document = await PDFDocument.create();
  document.setCreator('Print Imposition Studio');
  document.setProducer('Print Imposition Studio / pdf-lib');
  document.setTitle('Print Calibration Sheet');
  document.setSubject('Actual-size printer offset and scale measurement target');
  const regular = await document.embedFont(StandardFonts.Helvetica);
  const bold = await document.embedFont(StandardFonts.HelveticaBold);
  const page = document.addPage([pageWidthPt, pageHeightPt]);

  for (const line of plan.lines) {
    page.drawLine({
      start: { x: mmToPt(line.x1Mm), y: pageHeightPt - mmToPt(line.y1Mm) },
      end: { x: mmToPt(line.x2Mm), y: pageHeightPt - mmToPt(line.y2Mm) },
      thickness: mmToPt(line.strokeMm),
      color: line.tone === 'primary' ? rgb(0.08, 0.1, 0.12) : rgb(0.5, 0.54, 0.57),
    });
  }

  for (const text of plan.texts) {
    const font = text.weight === 'bold' ? bold : regular;
    const maximumWidthPt = mmToPt(text.maxWidthMm);
    const naturalWidthPt = font.widthOfTextAtSize(text.text, text.fontSizePt);
    const fontSizePt =
      naturalWidthPt > maximumWidthPt
        ? Math.max(4, text.fontSizePt * (maximumWidthPt / naturalWidthPt))
        : text.fontSizePt;
    page.drawText(text.text, {
      x: mmToPt(text.xMm),
      y: pageHeightPt - mmToPt(text.baselineYMm),
      size: fontSizePt,
      font,
      color: rgb(0.08, 0.1, 0.12),
    });
  }

  const bytes = await document.save({ useObjectStreams: false });
  const verified = await PDFDocument.load(bytes);
  if (verified.getPageCount() !== 1) throw new Error('Calibration PDF must contain one page');
  const verifiedPage = verified.getPage(0);
  if (
    Math.abs(verifiedPage.getWidth() - pageWidthPt) > 0.000001 ||
    Math.abs(verifiedPage.getHeight() - pageHeightPt) > 0.000001
  ) {
    throw new Error('Calibration PDF physical page verification failed');
  }
  return { bytes, plan, pageWidthPt, pageHeightPt };
}
