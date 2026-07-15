import { describe, expect, test } from 'vitest';
import { ProjectDocumentSchema } from '@/domain';
import {
  defaultColorManagement,
  defaultCropMarks,
  defaultExportSpec,
  makeP708Profile,
  makeProject,
} from '../tests/builders';

describe('ProjectDocumentSchema', () => {
  test('parses a fully valid project document', () => {
    expect(ProjectDocumentSchema.parse(makeProject())).toEqual(makeProject());
  });

  test('rejects runtime object URLs in asset records', () => {
    const project = makeProject();
    const projectWithObjectUrl = {
      ...project,
      assets: [{ ...project.assets[0]!, objectUrl: 'blob:x' }],
    };

    expect(ProjectDocumentSchema.safeParse(projectWithObjectUrl).success).toBe(false);
  });

  test.each([
    ['NaN rectangle coordinate', Number.NaN],
    ['infinite rectangle coordinate', Number.POSITIVE_INFINITY],
  ])('rejects %s', (_label, invalidX) => {
    const project = makeProject();
    project.items[0]!.trimBoxMm.x = invalidX;

    expect(ProjectDocumentSchema.safeParse(project).success).toBe(false);
  });

  test('rejects negative insets', () => {
    const project = makeProject();
    project.impositionInsetsMm.left = -0.01;

    expect(ProjectDocumentSchema.safeParse(project).success).toBe(false);
  });

  test('rejects a crop extending outside the normalized source', () => {
    const project = makeProject();
    project.items[0]!.placement!.crop = {
      x: 0.25,
      y: 0,
      width: 0.8,
      height: 1,
    };

    expect(ProjectDocumentSchema.safeParse(project).success).toBe(false);
  });

  test.each([
    ['8-bit samples', { bitsPerSample: 8 }],
    ['CMYK color', { colorModel: 'cmyk' }],
    ['LZW compression', { compression: 'lzw' }],
  ])('rejects TIFF export with %s', (_label, invalidField) => {
    const project = makeProject();
    project.export = {
      format: 'tiff',
      ppi: 600,
      range: 'paper-box',
      bitsPerSample: 16,
      colorModel: 'rgb',
      compression: 'deflate',
      outputProfileResourceId: 'profile-1',
      ...invalidField,
    } as typeof project.export;

    expect(ProjectDocumentSchema.safeParse(project).success).toBe(false);
  });

  test('accepts 16-bit RGB Deflate TIFF export', () => {
    const project = makeProject();
    project.export = {
      format: 'tiff',
      ppi: 600,
      range: 'paper-box',
      bitsPerSample: 16,
      colorModel: 'rgb',
      compression: 'deflate',
      outputProfileResourceId: 'profile-1',
    };

    expect(ProjectDocumentSchema.safeParse(project).success).toBe(true);
  });

  test('rejects unrecognized keys at the project root', () => {
    expect(
      ProjectDocumentSchema.safeParse({ ...makeProject(), transientSelection: [] }).success,
    ).toBe(false);
  });

  test('rejects unrecognized keys in nested records', () => {
    const project = makeProject();
    project.printProfile = {
      ...project.printProfile,
      condition: {
        ...project.printProfile.condition,
        driverMagic: true,
      },
    } as typeof project.printProfile;

    expect(ProjectDocumentSchema.safeParse(project).success).toBe(false);
  });

  test('builders return independent data', () => {
    const first = makeProject();
    first.printProfile.paper.name = 'Mutated';
    first.assets.push({ ...first.assets[0]!, id: 'asset-2' });
    first.cropMarks.enabled = false;

    const second = makeProject();
    expect(second.printProfile.paper.name).toBe('A4');
    expect(second.assets).toHaveLength(1);
    expect(second.cropMarks.enabled).toBe(true);
    expect(makeP708Profile()).not.toBe(makeP708Profile());
    expect(defaultCropMarks()).not.toBe(defaultCropMarks());
    expect(defaultExportSpec()).not.toBe(defaultExportSpec());
    expect(defaultColorManagement()).not.toBe(defaultColorManagement());
  });

  test('survives a JSON round trip without runtime URLs', () => {
    const project = makeProject();
    const json = JSON.stringify(project);
    const roundTripped: unknown = JSON.parse(json);

    expect(json).not.toContain('blob:');
    expect(json).not.toContain('objectUrl');
    expect(ProjectDocumentSchema.parse(roundTripped)).toEqual(project);
  });
});
