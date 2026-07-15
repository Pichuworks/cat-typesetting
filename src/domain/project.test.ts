import { describe, expect, test } from 'vitest';
import {
  AssetRecordSchema,
  CutPlanSchema,
  IccProfileResourceSchema,
  JpegExportSpecSchema,
  JsonValueSchema,
  LayoutDiagnosticSchema,
  ProjectDocumentSchema,
} from '@/domain';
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

describe('LayoutDiagnosticSchema', () => {
  const diagnosticWithData = (data: Record<string, unknown>) => ({
    severity: 'warning',
    code: 'TEST_DIAGNOSTIC',
    message: 'Test diagnostic',
    data,
  });

  test.each([
    ['Date', new Date('2026-07-15T00:00:00Z')],
    ['Map', new Map([['key', 'value']])],
    ['function', () => undefined],
    ['undefined', undefined],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
  ])('rejects non-JSON diagnostic data containing %s', (_label, value) => {
    expect(LayoutDiagnosticSchema.safeParse(diagnosticWithData({ nested: value })).success).toBe(
      false,
    );
  });

  test('accepts nested JSON diagnostic data', () => {
    const data = {
      string: 'value',
      number: 12.5,
      boolean: true,
      nullable: null,
      array: ['nested', 2, false, null, { leaf: 'value' }],
      object: { nested: { finite: -3.25 } },
    };

    expect(LayoutDiagnosticSchema.parse(diagnosticWithData(data)).data).toEqual(data);
  });

  test('rejects cyclic JSON diagnostic data without throwing', () => {
    const data: Record<string, unknown> = {};
    data.self = data;
    const diagnostic = diagnosticWithData(data);

    expect(() => LayoutDiagnosticSchema.safeParse(diagnostic)).not.toThrow();
    expect(LayoutDiagnosticSchema.safeParse(diagnostic).success).toBe(false);
  });
});

describe('JsonValueSchema', () => {
  test('rejects a root cyclic array without throwing', () => {
    const value: unknown[] = [];
    value.push(value);

    expect(() => JsonValueSchema.safeParse(value)).not.toThrow();
    expect(JsonValueSchema.safeParse(value).success).toBe(false);
  });
});

describe('CutPlanSchema', () => {
  test('strictly validates nested cut plan nodes', () => {
    const validPlan = {
      id: 'root',
      operation: 'sequence',
      itemIds: ['item-1'],
      children: [
        {
          id: 'cut-1',
          operation: 'horizontal-cut',
          positionMm: 10,
          itemIds: ['item-1'],
          children: [],
        },
      ],
    };

    expect(CutPlanSchema.safeParse(validPlan).success).toBe(true);
    expect(
      CutPlanSchema.safeParse({
        ...validPlan,
        children: [{ ...validPlan.children[0], runtimeHandle: 'not-serializable' }],
      }).success,
    ).toBe(false);
  });

  test('rejects cyclic children without throwing', () => {
    const cycle: Record<string, unknown> = {
      id: 'cyclic-cut-plan',
      operation: 'sequence',
      itemIds: [],
      children: [],
    };
    (cycle.children as unknown[]).push(cycle);

    expect(() => CutPlanSchema.safeParse(cycle)).not.toThrow();
    expect(CutPlanSchema.safeParse(cycle).success).toBe(false);
  });
});

describe('persisted blob keys', () => {
  const assetWithBlobKey = (blobKey: string) => ({
    id: 'asset-1',
    name: 'asset.tif',
    mimeType: 'image/tiff',
    widthPx: 100,
    heightPx: 100,
    blobKey,
    relinkState: 'linked',
  });

  const profileWithBlobKey = (blobKey: string) => ({
    id: 'profile-1',
    name: 'Output profile',
    blobKey,
    sha256: 'a'.repeat(64),
    byteLength: 128,
    colorSpace: 'rgb',
    relinkState: 'linked',
  });

  test.each(['blob:x', 'blob:https://example.test/runtime-id', 'BlOb:x'])(
    'rejects runtime URL key %s for assets and profiles',
    (blobKey) => {
      expect(AssetRecordSchema.safeParse(assetWithBlobKey(blobKey)).success).toBe(false);
      expect(IccProfileResourceSchema.safeParse(profileWithBlobKey(blobKey)).success).toBe(false);
    },
  );

  test('accepts persisted asset and profile keys', () => {
    expect(AssetRecordSchema.safeParse(assetWithBlobKey('asset:asset-1')).success).toBe(true);
    expect(
      IccProfileResourceSchema.safeParse(profileWithBlobKey('profile:profile-1')).success,
    ).toBe(true);
  });
});

describe('JpegExportSpecSchema', () => {
  const jpegExport = {
    format: 'jpeg',
    ppi: 600,
    range: 'printable-box',
    quality: 95,
    colorSpace: 'srgb',
  };

  test('rejects a missing JPEG bit depth', () => {
    expect(JpegExportSpecSchema.safeParse(jpegExport).success).toBe(false);
  });

  test('accepts required 8-bit JPEG output', () => {
    expect(JpegExportSpecSchema.safeParse({ ...jpegExport, bitsPerSample: 8 }).success).toBe(true);
  });

  test('rejects 16-bit JPEG output', () => {
    expect(JpegExportSpecSchema.safeParse({ ...jpegExport, bitsPerSample: 16 }).success).toBe(
      false,
    );
  });
});
