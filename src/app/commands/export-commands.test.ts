import { expect, test } from 'vitest';
import { BUILTIN_SRGB_PROFILE_ID } from '@/domain/export';
import { makeProject } from '../../tests/builders';
import { replaceExportFormat, replaceExportPpi, replaceExportRange } from './project-commands';

test('switches between strict JPEG, PNG, PDF, and TIFF contracts', () => {
  const png = replaceExportFormat(makeProject(), 'png');
  expect(png.export).toEqual({
    format: 'png',
    ppi: 600,
    range: 'printable-box',
    bitsPerSample: 16,
    colorModel: 'rgb',
    compression: 'deflate',
    outputProfileResourceId: BUILTIN_SRGB_PROFILE_ID,
  });
  expect(png.colorManagement.outputProfileResourceId).toBe(BUILTIN_SRGB_PROFILE_ID);

  const pdf = replaceExportFormat(png, 'pdf');
  expect(pdf.export).toEqual({
    format: 'pdf',
    ppi: 600,
    range: 'printable-box',
    bitsPerSample: 8,
    colorSpace: 'srgb',
    rasterFormat: 'png',
  });
  expect(pdf.colorManagement.outputProfileResourceId).toBeUndefined();

  const tiff = replaceExportFormat(makeProject(), 'tiff');
  expect(tiff.export).toEqual({
    format: 'tiff',
    ppi: 600,
    range: 'printable-box',
    bitsPerSample: 16,
    colorModel: 'rgb',
    compression: 'deflate',
    outputProfileResourceId: BUILTIN_SRGB_PROFILE_ID,
  });
  expect(tiff.colorManagement.outputProfileResourceId).toBe(BUILTIN_SRGB_PROFILE_ID);

  const jpeg = replaceExportFormat(pdf, 'jpeg');
  expect(jpeg.export).toMatchObject({
    format: 'jpeg',
    bitsPerSample: 8,
    colorSpace: 'srgb',
    quality: 95,
  });
  expect(jpeg.colorManagement.outputProfileResourceId).toBeUndefined();
});

test('requires an integer export PPI without changing millimetre geometry', () => {
  const project = makeProject();
  expect(replaceExportPpi(project, 72).export.ppi).toBe(72);
  expect(replaceExportPpi(project, 72).items).toEqual(project.items);
  expect(() => replaceExportPpi(project, 72.5)).toThrow();
});

test('switches export extent without changing paper or item geometry', () => {
  const project = makeProject();
  const fullPaper = replaceExportRange(project, 'paper-box');
  expect(fullPaper.export.range).toBe('paper-box');
  expect(fullPaper.printProfile).toEqual(project.printProfile);
  expect(fullPaper.items).toEqual(project.items);
});
