import { expect, test } from 'vitest';
import { BUILTIN_SRGB_PROFILE_ID } from '@/domain/export';
import { makeProject } from '../../tests/builders';
import { replaceExportFormat, replaceExportPpi } from './project-commands';

test('switches between strict JPEG, PNG, and TIFF contracts', () => {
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

  const jpeg = replaceExportFormat(png, 'jpeg');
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
