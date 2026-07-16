import { PDFDocument } from 'pdf-lib';
import { describe, expect, test } from 'vitest';
import { getFactoryPrintProfile } from '@/presets';
import { mmToPt } from '@/geometry/units';
import { createCalibrationSheetPlan, generateCalibrationPdf } from './calibration-pdf';

const inside = (value: number, minimum: number, maximum: number) =>
  value >= minimum - 0.000001 && value <= maximum + 0.000001;

describe('calibration sheet geometry', () => {
  test('creates two exact 100 mm references inside the P708 Printable Box', () => {
    const plan = createCalibrationSheetPlan(getFactoryPrintProfile('epson-p708-a4-example'));
    expect(plan.paperBoxMm).toEqual({ x: 0, y: 0, width: 210, height: 297 });
    expect(plan.printableBoxMm).toEqual({ x: 3, y: 3, width: 204, height: 291 });
    expect(plan.originReferenceMm).toEqual({ xMm: 7, yMm: 7 });
    expect(plan.referenceLengthMm).toBe(100);
    expect(plan.horizontalReferenceMm.x2Mm - plan.horizontalReferenceMm.x1Mm).toBe(100);
    expect(plan.verticalReferenceMm.y2Mm - plan.verticalReferenceMm.y1Mm).toBe(100);

    const right = plan.printableBoxMm.x + plan.printableBoxMm.width;
    const bottom = plan.printableBoxMm.y + plan.printableBoxMm.height;
    for (const line of plan.lines) {
      expect(inside(line.x1Mm, plan.printableBoxMm.x, right)).toBe(true);
      expect(inside(line.x2Mm, plan.printableBoxMm.x, right)).toBe(true);
      expect(inside(line.y1Mm, plan.printableBoxMm.y, bottom)).toBe(true);
      expect(inside(line.y2Mm, plan.printableBoxMm.y, bottom)).toBe(true);
    }
    expect(plan.lines.filter((line) => line.kind === 'tick')).toHaveLength(202);
  });

  test('orients the PDF page from the selected paper direction', async () => {
    const landscape = getFactoryPrintProfile('epson-p708-a4-example');
    landscape.orientation = 'landscape';
    const result = await generateCalibrationPdf(landscape);
    const document = await PDFDocument.load(result.bytes);
    expect(document.getPageCount()).toBe(1);
    expect(document.getTitle()).toBe('Print Calibration Sheet');
    expect(document.getSubject()).toContain('offset and scale');
    expect(document.getPage(0).getWidth()).toBeCloseTo(mmToPt(297), 6);
    expect(document.getPage(0).getHeight()).toBeCloseTo(mmToPt(210), 6);
    expect(result.plan.referenceLengthMm).toBe(100);
  });

  test('selects a shorter standard reference for a small custom sheet', () => {
    const profile = getFactoryPrintProfile('epson-p708-a4-example');
    profile.paper = { id: 'small', name: 'Small', widthMm: 60, heightMm: 80 };
    profile.hardInsetsFeedRelativeMm = {
      leading: 3,
      trailing: 3,
      crossLeft: 3,
      crossRight: 3,
    };
    const plan = createCalibrationSheetPlan(profile);
    expect(plan.referenceLengthMm).toBe(20);
    expect(plan.lines.every((line) => line.strokeMm > 0)).toBe(true);
  });

  test('rejects a sheet too small for legible calibration annotations', () => {
    const profile = getFactoryPrintProfile('epson-p708-a4-example');
    profile.paper = { id: 'tiny', name: 'Tiny', widthMm: 40, heightMm: 50 };
    profile.hardInsetsFeedRelativeMm = {
      leading: 1,
      trailing: 1,
      crossLeft: 1,
      crossRight: 1,
    };
    expect(() => createCalibrationSheetPlan(profile)).toThrow('at least 50 x 60 mm');
  });
});
