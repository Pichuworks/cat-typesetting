import { describe, expect, test } from 'vitest';
import {
  AssetRecordSchema,
  AcyclicReferenceSchema,
  ColorManagementSpecSchema,
  CutPlanSchema,
  IccProfileResourceSchema,
  JpegExportSpecSchema,
  JsonValueSchema,
  LayoutDiagnosticSchema,
  MAX_SERIALIZABLE_DEPTH,
  MAX_SERIALIZABLE_NODES,
  PdfExportSpecSchema,
  PngExportSpecSchema,
  PrintConditionProfileSchema,
  ProjectDocumentSchema,
} from '@/domain';
import {
  feedRelativeToPageInsets,
  getOrientedPaperDimensions,
  getPrintablePageInsets,
} from '@/geometry/feed-insets';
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

  test('adds an empty guide collection when opening a legacy version-one project', () => {
    const legacy = { ...makeProject(), schemaVersion: 1 as const };
    delete (legacy as Partial<typeof legacy>).guidesMm;
    expect(ProjectDocumentSchema.parse(legacy).guidesMm).toEqual([]);
  });

  test('adds default PPI thresholds when opening an older version-one project', () => {
    const legacy = { ...makeProject(), schemaVersion: 1 as const };
    delete (legacy as Partial<typeof legacy>).ppiThresholds;
    expect(ProjectDocumentSchema.parse(legacy).ppiThresholds).toEqual({
      high: 600,
      normal: 300,
      low: 200,
    });
  });

  test('validates guide IDs and Paper-global positions', () => {
    const duplicate = makeProject();
    duplicate.guidesMm = [
      { id: 'guide-1', axis: 'vertical', positionMm: 20, locked: false },
      { id: 'guide-1', axis: 'horizontal', positionMm: 30, locked: false },
    ];
    const duplicateResult = ProjectDocumentSchema.safeParse(duplicate);
    expect(duplicateResult.success).toBe(false);
    if (!duplicateResult.success) {
      expect(duplicateResult.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'guidesMm.1.id',
      );
    }

    const outside = makeProject();
    outside.guidesMm = [{ id: 'guide-outside', axis: 'vertical', positionMm: 211, locked: false }];
    const outsideResult = ProjectDocumentSchema.safeParse(outside);
    expect(outsideResult.success).toBe(false);
    if (!outsideResult.success) {
      expect(outsideResult.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'guidesMm.0.positionMm',
      );
    }
  });

  test.each([0, 3])('rejects unsupported schema version %s', (schemaVersion) => {
    expect(ProjectDocumentSchema.safeParse({ ...makeProject(), schemaVersion }).success).toBe(
      false,
    );
  });

  test('migrates a version-one quality box into Printable and emits version two', () => {
    const legacy = structuredClone(makeProject()) as unknown as Record<string, unknown>;
    legacy.schemaVersion = 1;
    const printProfile = legacy.printProfile as Record<string, unknown>;
    printProfile.qualityInsetsFeedRelativeMm = {
      leading: 2,
      trailing: 4,
      crossLeft: 1,
      crossRight: 6,
    };

    const migrated = ProjectDocumentSchema.parse(legacy);
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.printProfile.qualityInsetsFeedRelativeMm).toEqual({
      leading: 3,
      trailing: 4,
      crossLeft: 3,
      crossRight: 6,
    });
  });

  test.each([
    [
      'duplicate asset ID',
      (project: ReturnType<typeof makeProject>) => {
        project.assets.push({ ...project.assets[0]! });
      },
      'assets.1.id',
    ],
    [
      'duplicate profile ID',
      (project: ReturnType<typeof makeProject>) => {
        project.profiles.push({ ...project.profiles[0]!, sha256: 'b'.repeat(64) });
      },
      'profiles.1.id',
    ],
    [
      'duplicate profile digest',
      (project: ReturnType<typeof makeProject>) => {
        project.profiles.push({ ...project.profiles[0]!, id: 'profile-2' });
      },
      'profiles.1.sha256',
    ],
    [
      'duplicate item ID',
      (project: ReturnType<typeof makeProject>) => {
        project.items.push({ ...project.items[0]! });
      },
      'items.1.id',
    ],
    [
      'missing placement asset',
      (project: ReturnType<typeof makeProject>) => {
        project.items[0]!.placement!.assetId = 'asset-missing';
      },
      'items.0.placement.assetId',
    ],
    [
      'missing asset ICC profile',
      (project: ReturnType<typeof makeProject>) => {
        project.assets[0]!.iccProfileResourceId = 'profile-missing';
      },
      'assets.0.iccProfileResourceId',
    ],
  ] as const)('rejects %s with an issue at %s', (_label, mutate, expectedPath) => {
    const project = makeProject();
    mutate(project);
    const result = ProjectDocumentSchema.safeParse(project);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(expectedPath);
    }
  });

  test('requires color input assignments to reference existing assets and profiles', () => {
    const missingAsset = makeProject();
    missingAsset.colorManagement.inputProfileAssignments = { 'asset-missing': 'profile-1' };
    const missingProfile = makeProject();
    missingProfile.colorManagement.inputProfileAssignments = { 'asset-1': 'profile-missing' };

    for (const [project, expectedPath] of [
      [missingAsset, 'colorManagement.inputProfileAssignments.asset-missing'],
      [missingProfile, 'colorManagement.inputProfileAssignments.asset-1'],
    ] as const) {
      const result = ProjectDocumentSchema.safeParse(project);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(expectedPath);
      }
    }
  });

  test('requires TIFF output profile IDs to agree and resolve to RGB', () => {
    const makeTiffProject = () => {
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
      project.colorManagement.outputProfileResourceId = 'profile-1';
      return project;
    };

    const mismatch = makeTiffProject();
    mismatch.profiles.push({
      ...mismatch.profiles[0]!,
      id: 'profile-2',
      sha256: 'b'.repeat(64),
    });
    mismatch.colorManagement.outputProfileResourceId = 'profile-2';

    const missing = makeTiffProject();
    if (missing.export.format !== 'tiff') {
      throw new Error('Expected TIFF export fixture');
    }
    missing.export.outputProfileResourceId = 'profile-missing';
    missing.colorManagement.outputProfileResourceId = 'profile-missing';

    const cmyk = makeTiffProject();
    cmyk.profiles[0]!.colorSpace = 'cmyk';

    for (const [project, expectedPath] of [
      [mismatch, 'colorManagement.outputProfileResourceId'],
      [missing, 'export.outputProfileResourceId'],
      [cmyk, 'profiles.0.colorSpace'],
    ] as const) {
      const result = ProjectDocumentSchema.safeParse(project);
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(expectedPath);
      }
    }
  });

  test('requires a JPEG color-management output profile to resolve', () => {
    const dangling = makeProject();
    dangling.colorManagement.outputProfileResourceId = 'profile-missing';
    const result = ProjectDocumentSchema.safeParse(dangling);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'colorManagement.outputProfileResourceId',
      );
    }
  });

  test.each(['rgb', 'cmyk', 'gray'] as const)(
    'rejects JPEG color-management output profiles in %s space',
    (colorSpace) => {
      const project = makeProject();
      project.profiles[0]!.colorSpace = colorSpace;
      project.colorManagement.outputProfileResourceId = 'profile-1';
      const result = ProjectDocumentSchema.safeParse(project);

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
          'colorManagement.outputProfileResourceId',
        );
      }
    },
  );

  test('accepts JPEG input assignments when no output profile is selected', () => {
    const project = makeProject();
    delete project.colorManagement.outputProfileResourceId;

    expect(project.colorManagement.inputProfileAssignments).toEqual({ 'asset-1': 'profile-1' });
    expect(ProjectDocumentSchema.safeParse(project).success).toBe(true);
  });

  const makeMixedProject = () => {
    const project = makeProject();
    project.layoutRequest = {
      mode: 'mixed-size',
      groups: [
        {
          id: 'group-1',
          name: 'Postcards',
          trimWidthMm: 100,
          trimHeightMm: 148,
          quantity: 1,
          allowRotation: true,
        },
      ],
      optimization: 'sheet-utilization',
      gapMm: 0,
      cuttingChannelMm: 0,
      spacingStrategy: 'common-cut',
      assetShortagePolicy: 'blank',
    };
    project.items[0]!.quantityGroupId = 'group-1';
    return project;
  };

  test('rejects duplicate mixed-size group IDs with a concrete path', () => {
    const project = makeMixedProject();
    if (project.layoutRequest.mode !== 'mixed-size') {
      throw new Error('Expected mixed-size layout fixture');
    }
    project.layoutRequest.groups.push({ ...project.layoutRequest.groups[0]! });
    const result = ProjectDocumentSchema.safeParse(project);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'layoutRequest.groups.1.id',
      );
    }
  });

  test('validates quantity-group references only for mixed-size layouts', () => {
    const valid = makeMixedProject();
    expect(ProjectDocumentSchema.safeParse(valid).success).toBe(true);

    const dangling = makeMixedProject();
    dangling.items[0]!.quantityGroupId = 'group-missing';
    const result = ProjectDocumentSchema.safeParse(dangling);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'items.0.quantityGroupId',
      );
    }

    const manual = makeProject();
    manual.items[0]!.quantityGroupId = 'unregistered-metadata';
    expect(ProjectDocumentSchema.safeParse(manual).success).toBe(true);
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
    project.colorManagement.outputProfileResourceId = 'profile-1';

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

  test('defaults legacy image placements to bleed fill mode', () => {
    const legacy: unknown = JSON.parse(JSON.stringify(makeProject()));
    (legacy as { schemaVersion: number }).schemaVersion = 1;
    const placement = (legacy as { items: Array<{ placement?: Record<string, unknown> }> }).items[0]
      ?.placement;
    expect(placement).toBeDefined();
    delete placement?.bleedMode;

    const migrated = ProjectDocumentSchema.parse(legacy);
    expect(migrated.items[0]?.placement?.bleedMode).toBe('fill');
  });
});

describe('print profile feasibility', () => {
  const asymmetricFeedInsets = {
    leading: 1,
    trailing: 2,
    crossLeft: 3,
    crossRight: 4,
  };

  test.each([
    ['portrait', 'short', { top: 1, right: 3, bottom: 2, left: 4 }],
    ['portrait', 'long', { top: 3, right: 2, bottom: 4, left: 1 }],
    ['landscape', 'short', { top: 3, right: 2, bottom: 4, left: 1 }],
    ['landscape', 'long', { top: 1, right: 3, bottom: 2, left: 4 }],
  ] as const)('maps %s %s-edge feed axes', (orientation, feedEdge, expected) => {
    expect(feedRelativeToPageInsets(asymmetricFeedInsets, orientation, feedEdge)).toEqual(expected);
  });

  test('computes oriented dimensions and printable page insets', () => {
    const profile = makeP708Profile();

    expect(getOrientedPaperDimensions(profile.paper, 'portrait')).toEqual({
      widthMm: 210,
      heightMm: 297,
    });
    expect(getOrientedPaperDimensions(profile.paper, 'landscape')).toEqual({
      widthMm: 297,
      heightMm: 210,
    });
    expect(getPrintablePageInsets(profile)).toEqual({ top: 3, right: 3, bottom: 3, left: 3 });
  });

  test.each([
    ['hard', 'hardInsetsFeedRelativeMm'],
    ['quality', 'qualityInsetsFeedRelativeMm'],
  ] as const)('rejects non-positive %s printable axes', (_label, field) => {
    const profile = makeP708Profile();
    profile[field] = { leading: 294, trailing: 3, crossLeft: 3, crossRight: 3 };
    const result = PrintConditionProfileSchema.safeParse(profile);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(field);
    }
  });

  test('requires every quality-warning inset to contain the corresponding hard inset', () => {
    const profile = makeP708Profile();
    profile.qualityInsetsFeedRelativeMm = {
      leading: 2,
      trailing: 4,
      crossLeft: 5,
      crossRight: 6,
    };
    const result = PrintConditionProfileSchema.safeParse(profile);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'qualityInsetsFeedRelativeMm.leading',
      );
    }
  });

  test('does not include calibration in printable feasibility', () => {
    const profile = makeP708Profile();
    profile.calibration.offsetX = 10000;
    profile.calibration.offsetY = -10000;

    expect(PrintConditionProfileSchema.safeParse(profile).success).toBe(true);
  });

  test('validates user safety insets against the hard-inset-derived printable area', () => {
    const oversized = makeP708Profile();
    oversized.userSafetyInsetsMm.left = 200;
    oversized.userSafetyInsetsMm.right = 200;
    const oversizedResult = PrintConditionProfileSchema.safeParse(oversized);
    expect(oversizedResult.success).toBe(false);
    if (!oversizedResult.success) {
      expect(oversizedResult.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'userSafetyInsetsMm',
      );
    }

    const boundary = makeP708Profile();
    boundary.userSafetyInsetsMm.left = 102;
    boundary.userSafetyInsetsMm.right = 102;
    expect(PrintConditionProfileSchema.safeParse(boundary).success).toBe(false);

    const valid = makeP708Profile();
    valid.userSafetyInsetsMm.left = 100;
    valid.userSafetyInsetsMm.right = 100;
    expect(PrintConditionProfileSchema.safeParse(valid).success).toBe(true);
  });

  test('rejects combined user safety and imposition insets that exhaust printable width', () => {
    const project = makeProject();
    project.printProfile.userSafetyInsetsMm.left = 100;
    project.printProfile.userSafetyInsetsMm.right = 100;
    project.impositionInsetsMm.left = 2;
    project.impositionInsetsMm.right = 2;
    const result = ProjectDocumentSchema.safeParse(project);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'impositionInsetsMm',
      );
    }
  });

  test('allows safe insets at the trim boundary and rejects values beyond it', () => {
    const boundary = makeProject();
    boundary.items[0]!.safeInsetsMm = { top: 74, right: 50, bottom: 74, left: 50 };
    expect(ProjectDocumentSchema.safeParse(boundary).success).toBe(true);

    const outside = makeProject();
    outside.items[0]!.safeInsetsMm = { top: 74.1, right: 50, bottom: 74, left: 50 };
    const result = ProjectDocumentSchema.safeParse(outside);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path.join('.'))).toContain(
        'items.0.safeInsetsMm',
      );
    }
  });
});

describe('ColorManagementSpecSchema', () => {
  test('rejects whitespace-variant assignment keys instead of trimming collisions', () => {
    const colorManagement = defaultColorManagement();
    colorManagement.inputProfileAssignments = {
      asset: 'profile-1',
      ' asset ': 'profile-2',
    };

    expect(ColorManagementSpecSchema.safeParse(colorManagement).success).toBe(false);
  });

  test('accepts canonical assignment keys without transforming them', () => {
    const colorManagement = defaultColorManagement();
    colorManagement.inputProfileAssignments = { 'asset-1': 'profile-1' };
    const result = ColorManagementSpecSchema.safeParse(colorManagement);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.inputProfileAssignments).toEqual({ 'asset-1': 'profile-1' });
    }
  });

  test.each(['__proto__', 'prototype', 'constructor'])(
    'rejects own dangerous assignment key %s before record parsing',
    (key) => {
      const inputProfileAssignments: unknown = JSON.parse(`{"${key}":"profile-1"}`);
      const colorManagement = {
        ...defaultColorManagement(),
        inputProfileAssignments,
      };

      expect(ColorManagementSpecSchema.safeParse(colorManagement).success).toBe(false);
    },
  );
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

  test('exports the serialization budgets', () => {
    expect(MAX_SERIALIZABLE_DEPTH).toBe(128);
    expect(MAX_SERIALIZABLE_NODES).toBe(100000);
  });

  test.each([
    [
      'throwing',
      () => {
        throw new Error('getter must not run');
      },
    ],
    [
      'stateful',
      (() => {
        let state = 0;
        return () => ++state;
      })(),
    ],
  ])('rejects a %s getter without executing it', (_label, getter) => {
    let calls = 0;
    const value: Record<string, unknown> = {};
    Object.defineProperty(value, 'unsafe', {
      enumerable: true,
      get() {
        calls += 1;
        return getter();
      },
    });

    expect(() => JsonValueSchema.safeParse(value)).not.toThrow();
    expect(JsonValueSchema.safeParse(value).success).toBe(false);
    expect(calls).toBe(0);
  });

  test('enforces depth and node budgets without throwing', () => {
    let tooDeep: unknown = null;
    for (let depth = 0; depth < 129; depth += 1) {
      tooDeep = { child: tooDeep };
    }
    const tooMany = Array.from({ length: 100001 }, (_, index) => index);

    expect(() => JsonValueSchema.safeParse(tooDeep)).not.toThrow();
    expect(JsonValueSchema.safeParse(tooDeep).success).toBe(false);
    expect(() => JsonValueSchema.safeParse(tooMany)).not.toThrow();
    expect(JsonValueSchema.safeParse(tooMany).success).toBe(false);
  });

  test('rejects shared DAG identities and exponential DAG expansion', () => {
    const shared = { value: 1 };
    const sharedValue = { left: shared, right: shared };
    let exponential: unknown = { leaf: true };
    for (let node = 1; node < 26; node += 1) {
      exponential = { left: exponential, right: exponential };
    }

    expect(() => JsonValueSchema.safeParse(sharedValue)).not.toThrow();
    expect(JsonValueSchema.safeParse(sharedValue).success).toBe(false);
    expect(() => JsonValueSchema.safeParse(exponential)).not.toThrow();
    expect(JsonValueSchema.safeParse(exponential).success).toBe(false);
  });

  test('accepts ordinary trees, null-prototype objects, and own __proto__ data', () => {
    const nullPrototype = Object.assign(Object.create(null) as Record<string, unknown>, {
      child: { value: 1 },
    });
    Object.defineProperty(nullPrototype, '__proto__', {
      value: 'preserved',
      enumerable: true,
      configurable: true,
      writable: true,
    });
    const value = { left: { value: 1 }, right: { value: 1 }, nullPrototype };
    const result = JsonValueSchema.safeParse(value);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe(value);
      expect(Object.getOwnPropertyDescriptor(nullPrototype, '__proto__')?.value).toBe('preserved');
    }
  });

  test('rejects sparse arrays', () => {
    expect(JsonValueSchema.safeParse(new Array(1)).success).toBe(false);
  });

  test('the shared reference guard rejects getters and excessive depth without throwing', () => {
    const accessor: Record<string, unknown> = {};
    let calls = 0;
    Object.defineProperty(accessor, 'unsafe', {
      enumerable: true,
      get() {
        calls += 1;
        throw new Error('guard must not execute getters');
      },
    });
    let tooDeep: unknown = null;
    for (let depth = 0; depth < 129; depth += 1) {
      tooDeep = { child: tooDeep };
    }

    expect(() => AcyclicReferenceSchema.safeParse(accessor)).not.toThrow();
    expect(AcyclicReferenceSchema.safeParse(accessor).success).toBe(false);
    expect(calls).toBe(0);
    expect(AcyclicReferenceSchema.safeParse(tooDeep).success).toBe(false);
  });
});

describe('CutPlanSchema', () => {
  test('strictly validates nested cut plan nodes', () => {
    const validPlan = {
      type: 'cut',
      direction: 'horizontal',
      positionMm: 50,
      channelWidthMm: 3,
      boundsMm: { x: 0, y: 0, width: 100, height: 100 },
      first: {
        type: 'leaf',
        itemIds: ['item-1'],
        boundsMm: { x: 0, y: 0, width: 100, height: 50 },
      },
      second: {
        type: 'leaf',
        itemIds: ['item-2'],
        boundsMm: { x: 0, y: 50, width: 100, height: 50 },
      },
    };

    expect(CutPlanSchema.safeParse(validPlan).success).toBe(true);
    expect(CutPlanSchema.safeParse({ ...validPlan, channelWidthMm: 0 }).success).toBe(false);
    expect(
      CutPlanSchema.safeParse({
        ...validPlan,
        first: { ...validPlan.first, runtimeHandle: 'not-serializable' },
      }).success,
    ).toBe(false);
  });

  test('enforces leaf and binary cut fields', () => {
    const leaf = {
      type: 'leaf',
      itemIds: ['item-1'],
      boundsMm: { x: 0, y: 0, width: 10, height: 10 },
    };
    const cut = {
      type: 'cut',
      direction: 'vertical',
      positionMm: 5,
      boundsMm: { x: 0, y: 0, width: 10, height: 10 },
      first: leaf,
      second: leaf,
    };

    expect(CutPlanSchema.safeParse({ ...leaf, positionMm: 5 }).success).toBe(false);
    expect(
      CutPlanSchema.safeParse({
        type: cut.type,
        direction: cut.direction,
        boundsMm: cut.boundsMm,
        first: cut.first,
        second: cut.second,
      }).success,
    ).toBe(false);
    expect(
      CutPlanSchema.safeParse({
        type: cut.type,
        direction: cut.direction,
        positionMm: cut.positionMm,
        boundsMm: cut.boundsMm,
        first: cut.first,
      }).success,
    ).toBe(false);
  });

  test('rejects shared child identity without recursive expansion', () => {
    const sharedLeaf = {
      type: 'leaf',
      itemIds: ['item-1'],
      boundsMm: { x: 0, y: 0, width: 10, height: 10 },
    };
    const plan = {
      type: 'cut',
      direction: 'vertical',
      positionMm: 5,
      boundsMm: { x: 0, y: 0, width: 10, height: 10 },
      first: sharedLeaf,
      second: sharedLeaf,
    };

    expect(() => CutPlanSchema.safeParse(plan)).not.toThrow();
    expect(CutPlanSchema.safeParse(plan).success).toBe(false);
  });

  test('rejects cyclic children without throwing', () => {
    const leaf = {
      type: 'leaf',
      itemIds: [],
      boundsMm: { x: 0, y: 0, width: 1, height: 1 },
    };
    const cycle: Record<string, unknown> = {
      type: 'cut',
      direction: 'horizontal',
      positionMm: 0.5,
      boundsMm: { x: 0, y: 0, width: 1, height: 1 },
      first: leaf,
      second: leaf,
    };
    cycle.first = cycle;

    expect(() => CutPlanSchema.safeParse(cycle)).not.toThrow();
    expect(CutPlanSchema.safeParse(cycle).success).toBe(false);
  });
});

describe('builder defaults', () => {
  test('uses the approved working space and crop-mark defaults', () => {
    expect(defaultColorManagement().workingSpaceId).toBe('xyz-d50-float');
    expect(defaultColorManagement().outputProfileResourceId).toBeUndefined();
    expect(defaultCropMarks()).toEqual({
      enabled: true,
      strategy: 'auto',
      style: 'single',
      lengthMm: 5,
      offsetMm: 3,
      clearanceMm: 0,
      strokeMm: 0.1,
      colorMode: 'neutral-black',
      reserveSpace: 'automatic',
      collisionPolicy: 'switch-to-shared',
    });
  });
});

describe('persisted blob keys', () => {
  const assetResource = (relinkState: 'linked' | 'missing', blobKey?: string) => ({
    id: 'asset-1',
    name: 'asset.tif',
    mimeType: 'image/tiff',
    widthPx: 100,
    heightPx: 100,
    ...(blobKey === undefined ? {} : { blobKey }),
    relinkState,
  });

  const profileResource = (relinkState: 'linked' | 'missing', blobKey?: string) => ({
    id: 'profile-1',
    name: 'Output profile',
    ...(blobKey === undefined ? {} : { blobKey }),
    sha256: 'a'.repeat(64),
    byteLength: 128,
    colorSpace: 'rgb',
    relinkState,
  });

  test.each([
    ['linked with key', 'linked', 'asset:resource-1', true],
    ['linked without key', 'linked', undefined, false],
    ['missing without key', 'missing', undefined, true],
    ['missing with key', 'missing', 'asset:resource-1', true],
  ] as const)(
    'enforces %s consistently for assets and profiles',
    (_label, state, key, expected) => {
      expect(AssetRecordSchema.safeParse(assetResource(state, key)).success).toBe(expected);
      expect(IccProfileResourceSchema.safeParse(profileResource(state, key)).success).toBe(
        expected,
      );
    },
  );

  test.each(['blob:x', 'blob:https://example.test/runtime-id', 'BlOb:x'])(
    'rejects runtime URL key %s for assets and profiles',
    (blobKey) => {
      expect(AssetRecordSchema.safeParse(assetResource('linked', blobKey)).success).toBe(false);
      expect(IccProfileResourceSchema.safeParse(profileResource('linked', blobKey)).success).toBe(
        false,
      );
    },
  );

  test('accepts persisted asset and profile keys', () => {
    expect(AssetRecordSchema.safeParse(assetResource('linked', 'asset:asset-1')).success).toBe(
      true,
    );
    expect(
      IccProfileResourceSchema.safeParse(profileResource('linked', 'profile:profile-1')).success,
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

describe('PngExportSpecSchema', () => {
  test('accepts only the professional 16-bit RGB Deflate contract', () => {
    const valid = {
      format: 'png',
      ppi: 600,
      range: 'printable-box',
      bitsPerSample: 16,
      colorModel: 'rgb',
      compression: 'deflate',
      outputProfileResourceId: 'builtin-srgb',
    };
    expect(PngExportSpecSchema.safeParse(valid).success).toBe(true);
    expect(PngExportSpecSchema.safeParse({ ...valid, bitsPerSample: 8 }).success).toBe(false);
  });
});

describe('PdfExportSpecSchema', () => {
  test('accepts only the sRGB lossless-raster PDF contract', () => {
    const valid = {
      format: 'pdf',
      ppi: 600,
      range: 'printable-box',
      bitsPerSample: 8,
      colorSpace: 'srgb',
      rasterFormat: 'png',
    };
    expect(PdfExportSpecSchema.safeParse(valid).success).toBe(true);
    expect(PdfExportSpecSchema.safeParse({ ...valid, rasterFormat: 'jpeg' }).success).toBe(false);
  });
});
