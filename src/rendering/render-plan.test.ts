import { expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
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
    sourceRectPx: { left: 0, top: 24, right: 2400, bottom: 3576 },
    destinationPx: { left: 165, top: 165, right: 2528, bottom: 3661 },
    clipPx: { left: 165, top: 165, right: 2528, bottom: 3661 },
    rotationDeg: 0,
  });
  expect(plan.requiredAssetIds).toEqual(['asset-1']);
  expect(plan.requiredProfileIds).toEqual(['profile-1']);
  expect(plan.memory.rgba8Bytes).toBe(4819 * 6874 * 4);
  expect(Object.isFrozen(plan)).toBe(true);
  expect(Object.isFrozen(plan.images[0])).toBe(true);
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
