import { expect, test } from 'vitest';
import { rectMmToPixelBounds } from '@/geometry/units';
import { makeProject } from '../tests/builders';
import { cropMarkPixelBounds, pixelBoundsIntersect } from './crop-mark-pixels';
import { buildRenderPlan, RenderPlanBuildError } from './render-plan';

test('builds one immutable P708 printable-area plan with independent pixel boundaries', () => {
  const project = makeProject();
  const plan = buildRenderPlan(project);

  expect(plan.output).toMatchObject({
    range: 'printable-box',
    paperOriginMm: { x: 3, y: 3 },
    widthMm: 204,
    heightMm: 291,
    widthPx: 4819,
    heightPx: 6874,
    ppi: 600,
  });
  expect(plan.images).toHaveLength(1);
  expect(plan.images[0]).toMatchObject({
    itemId: 'item-1',
    assetId: 'asset-1',
    sourceRectPx: { left: 0, top: 57, right: 2400, bottom: 3543 },
    destinationPx: { left: 94, top: 94, right: 2598, bottom: 3732 },
    clipPx: { left: 94, top: 94, right: 2598, bottom: 3732 },
    rotationDeg: 0,
  });
  expect(plan.requiredAssetIds).toEqual(['asset-1']);
  expect(plan.requiredProfileIds).toEqual(['profile-1']);
  expect(plan.memory.rgba8Bytes).toBe(4819 * 6874 * 4);
  expect(plan.memory.risk).toBe('normal');
  expect(plan.preflight).toEqual({
    lowPpiImageIds: [],
    qualityWarningItemIds: [],
    outsideImpositionItemIds: [],
    outsidePrintableItemIds: [],
    unfilledBleedItemIds: [],
  });
  expect(plan.images[0]?.effectivePpi.x).toBeCloseTo(575.0943396, 6);
  expect(Object.isFrozen(plan)).toBe(true);
  expect(Object.isFrozen(plan.images[0])).toBe(true);
});

test('warns without blocking when calibrated Bleed enters the quality warning area', () => {
  const project = makeProject();
  project.cropMarks.enabled = false;
  project.printProfile.qualityInsetsFeedRelativeMm = {
    leading: 10,
    trailing: 10,
    crossLeft: 10,
    crossRight: 10,
  };

  const plan = buildRenderPlan(project);
  expect(plan.preflight.qualityWarningItemIds).toEqual(['item-1']);
  expect(plan.preflight.outsideImpositionItemIds).toEqual([]);
  expect(plan.preflight.outsidePrintableItemIds).toEqual([]);
  expect(plan.processingFit).toBe(true);
  expect(plan.diagnostics).toContainEqual(
    expect.objectContaining({
      severity: 'warning',
      code: 'RENDER_CONTENT_IN_QUALITY_WARNING_AREA',
      relatedItemIds: ['item-1'],
    }),
  );
});

test('rejects Bleed outside Imposition even when it remains inside Printable', () => {
  const project = makeProject();
  project.cropMarks.enabled = false;
  project.printProfile.userSafetyInsetsMm = { top: 5, right: 5, bottom: 5, left: 5 };
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 4, y: 10, width: 100, height: 148 },
    bleedInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
    placement: undefined,
  };

  const plan = buildRenderPlan(project);
  expect(plan.preflight.outsideImpositionItemIds).toEqual(['item-1']);
  expect(plan.preflight.outsidePrintableItemIds).toEqual([]);
  expect(plan.processingFit).toBe(false);
  expect(plan.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'RENDER_CONTENT_OUTSIDE_IMPOSITION',
  );
});

test('builds a 16-bit PNG adapter plan without changing geometry', () => {
  const project = makeProject();
  project.export = {
    format: 'png',
    ppi: 600,
    range: 'printable-box',
    bitsPerSample: 16,
    colorModel: 'rgb',
    compression: 'deflate',
    outputProfileResourceId: 'builtin-srgb',
  };
  project.colorManagement.outputProfileResourceId = 'builtin-srgb';
  const plan = buildRenderPlan(project);
  expect(plan.output).toMatchObject({
    format: 'png',
    bitsPerSample: 16,
    widthPx: 4819,
    heightPx: 6874,
    encoder: { format: 'png', compression: 'deflate' },
  });
  expect(plan.colorManagement.outputProfile).toEqual({ kind: 'builtin', profile: 'srgb' });
  expect(plan.memory.estimatedPeakBytes).toBeGreaterThan(
    buildRenderPlan(makeProject()).memory.estimatedPeakBytes,
  );
});

test('builds an exact-page PDF adapter plan from the same pixel geometry', () => {
  const project = makeProject();
  project.export = {
    format: 'pdf',
    ppi: 600,
    range: 'printable-box',
    bitsPerSample: 8,
    colorSpace: 'srgb',
    rasterFormat: 'png',
  };
  project.colorManagement.outputProfileResourceId = undefined;
  const plan = buildRenderPlan(project);
  expect(plan.output).toMatchObject({
    format: 'pdf',
    bitsPerSample: 8,
    widthMm: 204,
    heightMm: 291,
    widthPx: 4819,
    heightPx: 6874,
    encoder: { format: 'pdf', rasterFormat: 'png' },
  });
  expect(plan.colorManagement.outputProfile).toEqual({ kind: 'builtin', profile: 'srgb' });
});

test('applies measured printer calibration to every output-space boundary', () => {
  const project = makeProject();
  project.printProfile.calibration = {
    offsetX: 1,
    offsetY: -0.5,
    scaleX: 1.01,
    scaleY: 0.99,
  };
  const calibrated = buildRenderPlan(project);
  const identity = buildRenderPlan(makeProject());
  expect(calibrated.images[0]?.destinationPx.left).not.toBe(identity.images[0]?.destinationPx.left);
  expect(calibrated.images[0]?.destinationPx.width).toBeGreaterThan(
    identity.images[0]!.destinationPx.width,
  );
  expect(calibrated.images[0]?.effectivePpi.x).toBeLessThan(identity.images[0]!.effectivePpi.x);
});

test('reports calibrated bleed outside Printable Box as a processing failure', () => {
  const project = makeProject();
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 3, y: 3, width: 100, height: 148 },
  };
  const plan = buildRenderPlan(project);
  expect(plan.processingFit).toBe(false);
  expect(plan.preflight.outsidePrintableItemIds).toEqual(['item-1']);
  expect(plan.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'RENDER_CONTENT_OUTSIDE_PRINTABLE',
  );
});

test('filters crop marks moved outside Printable Box by calibration while the product still fits', () => {
  const project = makeProject();
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 20, y: 20, width: 100, height: 148 },
    bleedInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
  };
  project.printProfile.calibration = { offsetX: -10, offsetY: 0, scaleX: 1, scaleY: 1 };

  const plan = buildRenderPlan(project);
  expect(plan.preflight.outsidePrintableItemIds).toEqual([]);
  expect(plan.processingFit).toBe(false);
  expect(plan.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_OUTSIDE_PRINTABLE_BOX',
  );
  expect(plan.cropMarks.every((mark) => mark.startPx.x >= 0 && mark.endPx.x >= 0)).toBe(true);
});

test('filters a physically valid crop mark whose minimum pixel stroke snaps outside at low PPI', () => {
  const project = makeProject();
  project.export.ppi = 72;
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 106.95, y: 50, width: 100, height: 148 },
    bleedInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
    placement: undefined,
  };

  const plan = buildRenderPlan(project);
  expect(plan.preflight.outsidePrintableItemIds).toEqual([]);
  expect(plan.processingFit).toBe(false);
  expect(plan.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'RENDER_CROP_MARK_OUTSIDE_PIXEL_CANVAS',
  );
  const trim = rectMmToPixelBounds({ x: 103.95, y: 47, width: 100, height: 148 }, 72);
  expect(
    plan.cropMarks.every((mark) => {
      const bounds = cropMarkPixelBounds(mark);
      return (
        bounds.left >= 0 &&
        bounds.top >= 0 &&
        bounds.right <= plan.output.widthPx &&
        bounds.bottom <= plan.output.heightPx &&
        !pixelBoundsIntersect(bounds, trim)
      );
    }),
  ).toBe(true);
});

test('reports placements below the normal effective PPI threshold', () => {
  const project = makeProject();
  project.assets[0] = { ...project.assets[0]!, widthPx: 800, heightPx: 1200 };
  const plan = buildRenderPlan(project);
  expect(plan.preflight.lowPpiImageIds).toEqual(['image:item-1']);
});

test('uses the project PPI thresholds for export preflight', () => {
  const project = makeProject();
  expect(buildRenderPlan(project).preflight.lowPpiImageIds).toEqual([]);
  project.ppiThresholds = { high: 700, normal: 600, low: 580 };
  expect(buildRenderPlan(project).preflight.lowPpiImageIds).toEqual(['image:item-1']);
});

test('reports declared bleed that image placement does not fill', () => {
  const project = makeProject();
  project.items[0]!.placement = {
    ...project.items[0]!.placement!,
    bleedMode: 'trim-only',
  };
  const plan = buildRenderPlan(project);
  expect(plan.processingFit).toBe(false);
  expect(plan.preflight.unfilledBleedItemIds).toEqual(['item-1']);
  expect(plan.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'RENDER_IMAGE_BLEED_UNFILLED',
  );
});

test('blocks exports whose conservative peak estimate exceeds two GiB', () => {
  const project = makeProject();
  project.export.ppi = 1200;
  const plan = buildRenderPlan(project);
  expect(plan.memory.estimatedPeakBytes).toBeGreaterThan(2 * 1024 ** 3);
  expect(plan.memory.risk).toBe('blocked');
});

test('selects a user-assigned profile and deduplicates resource requirements', () => {
  const project = makeProject();
  project.assets[0] = {
    ...project.assets[0]!,
    iccProfileResourceId: undefined,
  };
  const plan = buildRenderPlan(project);
  expect(plan.images[0]?.inputProfile).toMatchObject({
    origin: 'user-assigned',
    reference: { kind: 'resource', resourceId: 'profile-1' },
  });
  expect(plan.requiredProfileIds).toEqual(['profile-1']);
});

test('blocks untagged CMYK instead of silently assuming an RGB space', () => {
  const project = makeProject();
  project.assets[0] = {
    ...project.assets[0]!,
    colorModel: 'cmyk',
    iccProfileResourceId: undefined,
  };
  project.colorManagement.inputProfileAssignments = {};
  expect(() => buildRenderPlan(project)).toThrow(RenderPlanBuildError);
  try {
    buildRenderPlan(project);
  } catch (error) {
    expect((error as RenderPlanBuildError).diagnostics[0]?.code).toBe(
      'RENDER_CMYK_PROFILE_REQUIRED',
    );
  }
});

test('blocks missing original resources before a worker starts', () => {
  const project = makeProject();
  project.assets[0] = { ...project.assets[0]!, relinkState: 'missing' };
  expect(() => buildRenderPlan(project)).toThrow(/原始图片不可用/);
});

test('uses the same physical crop-mark geometry with snapped butt-cap pixels', () => {
  const project = makeProject();
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 55, y: 74.5, width: 100, height: 148 },
    bleedInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
    placement: undefined,
  };
  const plan = buildRenderPlan(project);
  expect(plan.cropMarks.length).toBeGreaterThan(0);
  expect(plan.cropMarks.every((mark) => mark.lineCap === 'butt')).toBe(true);
  expect(plan.cropMarks.every((mark) => mark.strokePx >= 1)).toBe(true);
  expect(
    plan.cropMarks.every((mark) =>
      mark.axis === 'horizontal'
        ? mark.startPx.y === mark.endPx.y
        : mark.startPx.x === mark.endPx.x,
    ),
  ).toBe(true);
});

test('carries Trim and Bleed double marks through the shared RenderPlan', () => {
  const project = makeProject();
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 55, y: 74.5, width: 100, height: 148 },
    bleedInsetsMm: { top: 3, right: 3, bottom: 3, left: 3 },
    placement: undefined,
  };
  project.cropMarks = { ...project.cropMarks, style: 'double' };
  const plan = buildRenderPlan(project);
  expect(plan.processingFit).toBe(true);
  expect(plan.cropMarks).toHaveLength(16);
  expect(new Set(plan.cropMarks.map((mark) => mark.id)).size).toBe(16);
});

test('migrates the old placeholder working-space id explicitly', () => {
  const project = makeProject();
  project.colorManagement.workingSpaceId = 'linear-rec2020';
  const plan = buildRenderPlan(project);
  expect(plan.colorManagement.workingSpaceId).toBe('xyz-d50-float');
  expect(plan.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'RENDER_WORKING_SPACE_MIGRATED',
  );
});
