import { expect, test } from 'vitest';
import { BUILTIN_SRGB_PROFILE_ID } from '@/domain/export';
import { makeProject } from '../../tests/builders';
import {
  replaceExportFormat,
  replaceExportOutputProfile,
  replaceExportPpi,
  replaceExportRange,
  replacePrintProfile,
  replacePpiThresholds,
} from './project-commands';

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

test('replaces ordered PPI thresholds without changing placement geometry', () => {
  const project = makeProject();
  const next = replacePpiThresholds(project, { high: 500, normal: 250, low: 150 });
  expect(next.ppiThresholds).toEqual({ high: 500, normal: 250, low: 150 });
  expect(next.items).toEqual(project.items);
  expect(() => replacePpiThresholds(project, { high: 300, normal: 500, low: 150 })).toThrow();
});

test('switches export extent without changing paper or item geometry', () => {
  const project = makeProject();
  const fullPaper = replaceExportRange(project, 'paper-box');
  expect(fullPaper.export.range).toBe('paper-box');
  expect(fullPaper.printProfile).toEqual(project.printProfile);
  expect(fullPaper.items).toEqual(project.items);
});

test('applies the print profile output recipe without losing PPI or raster ICC selection', () => {
  const project = makeProject();
  const fullSheetProfile = {
    ...project.printProfile,
    outputRecipe: { canvas: 'full-sheet-pdf' as const, downstreamScaling: 'actual-size' as const },
  };
  const fullSheet = replacePrintProfile(project, fullSheetProfile);
  expect(fullSheet.export).toEqual({
    format: 'pdf',
    ppi: 600,
    range: 'paper-box',
    bitsPerSample: 8,
    colorSpace: 'srgb',
    rasterFormat: 'png',
  });

  const printable = replacePrintProfile(fullSheet, {
    ...fullSheetProfile,
    outputRecipe: { canvas: 'printable-area-raster', downstreamScaling: 'actual-size' },
  });
  expect(printable.export).toMatchObject({
    format: 'jpeg',
    ppi: 600,
    range: 'printable-box',
    quality: 95,
  });

  const customTiff = replaceExportOutputProfile(replaceExportFormat(project, 'tiff'), 'profile-1');
  const tiff = replacePrintProfile(customTiff, {
    ...project.printProfile,
    outputRecipe: { canvas: 'printable-area-raster', downstreamScaling: 'none' },
  });
  expect(tiff.export).toMatchObject({
    format: 'tiff',
    range: 'printable-box',
    outputProfileResourceId: 'profile-1',
  });
});

test('selects a linked RGB output profile and preserves it between PNG and TIFF', () => {
  const tiff = replaceExportFormat(makeProject(), 'tiff');
  const custom = replaceExportOutputProfile(tiff, 'profile-1');
  if (custom.export.format !== 'tiff') throw new Error('Expected TIFF export');
  expect(custom.export.outputProfileResourceId).toBe('profile-1');
  expect(custom.colorManagement.outputProfileResourceId).toBe('profile-1');

  const png = replaceExportFormat(custom, 'png');
  if (png.export.format !== 'png') throw new Error('Expected PNG export');
  expect(png.export.outputProfileResourceId).toBe('profile-1');
  expect(png.colorManagement.outputProfileResourceId).toBe('profile-1');
});

test('rejects missing and non-RGB output profiles', () => {
  const tiff = replaceExportFormat(makeProject(), 'tiff');
  const missing = {
    ...tiff,
    profiles: tiff.profiles.map((profile) => ({ ...profile, relinkState: 'missing' as const })),
  };
  expect(() => replaceExportOutputProfile(missing, 'profile-1')).toThrow('输出 ICC 配置不可用');

  const gray = {
    ...tiff,
    profiles: tiff.profiles.map((profile) => ({ ...profile, colorSpace: 'gray' as const })),
  };
  expect(() => replaceExportOutputProfile(gray, 'profile-1')).toThrow('输出 ICC 必须为 RGB');
});
