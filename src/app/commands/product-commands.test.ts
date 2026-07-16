import { expect, test } from 'vitest';
import { ProjectDocumentSchema } from '@/domain/project';
import { layoutFixedSize } from '@/layout';
import { makeProject } from '../../tests/builders';
import {
  createFixedProjectProducts,
  effectiveFixedProductGapMm,
  applyFixedLayoutToProject,
  addProjectProfile,
  deleteProjectAsset,
  replaceProjectAsset,
  replaceProjectProfile,
  rotateProjectItems,
  replaceAssetInputProfile,
  replaceItemAsset,
  updateImagePlacementControls,
  updateItemSafe,
} from './project-commands';

const spec = {
  trimWidthMm: 100,
  trimHeightMm: 148,
  quantity: 3,
  bleedMm: 0,
  safeMm: 5,
  gapMm: 3,
  allowRotation: true,
  allowScaleDown: false,
  assetShortagePolicy: 'blank' as const,
};

test('creates blank products when assets run out', () => {
  let nextId = 0;
  const project = createFixedProjectProducts(makeProject(), spec, () => String(++nextId));
  expect(project.items).toHaveLength(3);
  expect(project.items.filter((item) => item.placement)).toHaveLength(1);
  expect(project.layoutRequest).toMatchObject({
    mode: 'fixed-size-fixed-quantity',
    quantity: 3,
    allowScaleDown: false,
  });
  expect(ProjectDocumentSchema.parse(project)).toEqual(project);
});

test('cycles assets only when the user selects the cycle policy', () => {
  const project = createFixedProjectProducts(
    makeProject(),
    { ...spec, assetShortagePolicy: 'cycle' },
    () => crypto.randomUUID(),
  );
  expect(project.items.map((item) => item.placement?.assetId)).toEqual([
    'asset-1',
    'asset-1',
    'asset-1',
  ]);
});

test('raises trim spacing to the sum of independent bleed edges', () => {
  const project = createFixedProjectProducts(makeProject(), { ...spec, bleedMm: 3, gapMm: 2 }, () =>
    crypto.randomUUID(),
  );
  expect(project.layoutRequest).toMatchObject({
    spacingStrategy: 'independent-bleed',
    gapMm: 6,
  });
});

test('adds an explicitly selected cutting channel outside both bleed edges', () => {
  const channelSpec = {
    ...spec,
    bleedMm: 2,
    gapMm: 1,
    spacingStrategy: 'independent-channel' as const,
    cuttingChannelMm: 3,
  };
  expect(effectiveFixedProductGapMm(channelSpec)).toBe(7);
  const project = createFixedProjectProducts(makeProject(), channelSpec, () => crypto.randomUUID());
  expect(project.layoutRequest).toMatchObject({
    spacingStrategy: 'independent-channel',
    gapMm: 7,
    cuttingChannelMm: 3,
  });
});

test('rejects common-cut or white-gap requests that declare independent bleed', () => {
  for (const spacingStrategy of ['common-cut', 'white-gap'] as const) {
    expect(() =>
      createFixedProjectProducts(makeProject(), { ...spec, bleedMm: 2, spacingStrategy }),
    ).toThrow(RangeError);
  }
});

test('applies fixed layout geometry and the exact current workflow parameters atomically', () => {
  const initialSpec = { ...spec, quantity: 2, gapMm: 0 };
  const project = createFixedProjectProducts(makeProject(), initialSpec, () => crypto.randomUUID());
  const nextSpec = { ...initialSpec, bleedMm: 1, safeMm: 4, gapMm: 3 };
  const result = layoutFixedSize({
    boundsMm: { x: 3, y: 3, width: 204, height: 291 },
    trimWidthMm: 100,
    trimHeightMm: 148,
    quantity: 2,
    gapMm: 3,
    allowRotation: true,
    allowScaleDown: false,
    itemIds: project.items.map((item) => item.id),
  });

  const next = applyFixedLayoutToProject(project, result, nextSpec);
  expect(next.layoutRequest).toMatchObject({
    mode: 'fixed-size-fixed-quantity',
    gapMm: 3,
    spacingStrategy: 'independent-bleed',
  });
  expect(next.items.every((item) => item.bleedInsetsMm.top === 1)).toBe(true);
  expect(next.items.every((item) => item.safeInsetsMm.top === 4)).toBe(true);
  expect(next.items.map((item) => item.trimBoxMm)).toEqual(
    result.placements.map((placement) => placement.rectMm),
  );
  expect(ProjectDocumentSchema.parse(next)).toEqual(next);
});

test('updates image controls without moving Trim or crop-mark authority', () => {
  const project = makeProject();
  const next = updateImagePlacementControls(project, 'item-1', {
    fitMode: 'contain',
    bleedMode: 'trim-only',
    zoom: 1.25,
    offsetX: 2,
    alignment: { horizontal: 'end', vertical: 'start' },
  });
  expect(next.items[0]?.trimBoxMm).toEqual(project.items[0]?.trimBoxMm);
  expect(next.items[0]?.placement?.frameMm).toEqual(project.items[0]?.placement?.frameMm);
  expect(next.items[0]?.placement).toMatchObject({
    fitMode: 'contain',
    bleedMode: 'trim-only',
    zoom: 1.25,
    offsetX: 2,
    alignment: { horizontal: 'end', vertical: 'start' },
  });
});

test('assigns, replaces, and clears item content without moving production geometry', () => {
  const project = makeProject();
  const original = project.items[0]!;
  project.assets.push({
    ...project.assets[0]!,
    id: 'asset-2',
    name: 'replacement.tif',
    blobKey: 'asset:asset-2',
  });
  project.items[0] = {
    ...original,
    placement: {
      ...original.placement!,
      fitMode: 'contain',
      crop: { x: 0.2, y: 0.1, width: 0.6, height: 0.7 },
      zoom: 1.8,
      offsetX: 4,
      offsetY: -2,
      rotationDeg: 90,
    },
  };
  const geometry = {
    trim: project.items[0].trimBoxMm,
    bleed: project.items[0].bleedInsetsMm,
    safe: project.items[0].safeInsetsMm,
  };

  const replaced = replaceItemAsset(project, 'item-1', 'asset-2');
  expect(replaced.items[0]?.placement).toMatchObject({
    assetId: 'asset-2',
    fitMode: 'contain',
    crop: { x: 0, y: 0, width: 1, height: 1 },
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotationDeg: 0,
  });
  expect(replaced.items[0]).toMatchObject({
    trimBoxMm: geometry.trim,
    bleedInsetsMm: geometry.bleed,
    safeInsetsMm: geometry.safe,
  });
  const cleared = replaceItemAsset(replaced, 'item-1', undefined);
  expect(cleared.items[0]?.placement).toBeUndefined();
  expect(ProjectDocumentSchema.parse(cleared)).toEqual(cleared);
});

test('updates safe insets without changing Trim or Bleed geometry', () => {
  const project = makeProject();
  const next = updateItemSafe(project, ['item-1'], { top: 4, right: 6, bottom: 8, left: 10 });

  expect(next.items[0]?.safeInsetsMm).toEqual({ top: 4, right: 6, bottom: 8, left: 10 });
  expect(next.items[0]?.trimBoxMm).toEqual(project.items[0]?.trimBoxMm);
  expect(next.items[0]?.bleedInsetsMm).toEqual(project.items[0]?.bleedInsetsMm);
  expect(ProjectDocumentSchema.parse(next)).toEqual(next);
});

test('rotates Trim, image content, Bleed, and Safe as one physical product', () => {
  const project = makeProject();
  project.items[0] = {
    ...project.items[0]!,
    bleedInsetsMm: { top: 1, right: 2, bottom: 3, left: 4 },
    safeInsetsMm: { top: 5, right: 6, bottom: 7, left: 8 },
  };
  const original = project.items[0];
  const rotated = rotateProjectItems(project, ['item-1']).items[0]!;

  expect(rotated.trimBoxMm).toEqual({ x: -14, y: 34, width: 148, height: 100 });
  expect(rotated.bleedInsetsMm).toEqual({ top: 4, right: 1, bottom: 2, left: 3 });
  expect(rotated.safeInsetsMm).toEqual({ top: 8, right: 5, bottom: 6, left: 7 });
  expect(rotated.placement).toMatchObject({
    frameMm: rotated.trimBoxMm,
    rotationDeg: 90,
  });

  let fourTurns = project;
  for (let turn = 0; turn < 4; turn += 1) {
    fourTurns = rotateProjectItems(fourTurns, ['item-1']);
  }
  expect(fourTurns.items[0]).toEqual(original);
});

test('deletes an asset by detaching placements and input profile assignments', () => {
  const project = makeProject();
  project.colorManagement.inputProfileAssignments = { 'asset-1': 'profile-1' };
  const next = deleteProjectAsset(project, 'asset-1');

  expect(next.assets).toHaveLength(0);
  expect(next.items[0]?.placement).toBeUndefined();
  expect(next.colorManagement.inputProfileAssignments).toEqual({});
  expect(next.items[0]?.trimBoxMm).toEqual(project.items[0]?.trimBoxMm);
  expect(ProjectDocumentSchema.parse(next)).toEqual(next);
});

test('assigns and clears a linked input ICC without changing image or Trim geometry', () => {
  const project = makeProject();
  const asset = project.assets[0]!;
  project.assets = [{ ...asset, colorModel: 'cmyk', iccProfileResourceId: undefined }];
  project.profiles = [{ ...project.profiles[0]!, colorSpace: 'cmyk' }];
  project.colorManagement.inputProfileAssignments = {};

  const assigned = replaceAssetInputProfile(project, 'asset-1', 'profile-1');
  expect(assigned.colorManagement.inputProfileAssignments).toEqual({ 'asset-1': 'profile-1' });
  expect(assigned.items).toEqual(project.items);
  expect(assigned.assets).toEqual(project.assets);

  const cleared = replaceAssetInputProfile(assigned, 'asset-1', undefined);
  expect(cleared.colorManagement.inputProfileAssignments).toEqual({});
  expect(ProjectDocumentSchema.parse(cleared)).toEqual(cleared);
});

test('rejects missing, unavailable, embedded, and colour-space-mismatched input profiles', () => {
  const project = makeProject();
  expect(() => replaceAssetInputProfile(project, 'asset-1', 'profile-1')).toThrow(
    'already has an embedded ICC',
  );

  project.assets = [{ ...project.assets[0]!, colorModel: 'cmyk', iccProfileResourceId: undefined }];
  project.colorManagement.inputProfileAssignments = {};
  expect(() => replaceAssetInputProfile(project, 'asset-1', 'missing')).toThrow(
    'Unknown input ICC',
  );
  expect(() => replaceAssetInputProfile(project, 'asset-1', 'profile-1')).toThrow('色彩空间不匹配');

  project.profiles = [{ ...project.profiles[0]!, colorSpace: 'cmyk', relinkState: 'missing' }];
  expect(() => replaceAssetInputProfile(project, 'asset-1', 'profile-1')).toThrow(
    '输入 ICC 配置不可用',
  );
});

test('relinks an asset without changing its id, order, or product references', () => {
  const project = makeProject();
  const replacement = {
    ...project.assets[0]!,
    name: 'replacement.png',
    mimeType: 'image/png',
    widthPx: 1200,
    heightPx: 1800,
    relinkState: 'linked' as const,
    blobKey: 'asset:asset-1:replacement',
  };
  const next = replaceProjectAsset(project, replacement);

  expect(next.assets[0]).toEqual(replacement);
  expect(next.items[0]?.placement?.assetId).toBe('asset-1');
  expect(ProjectDocumentSchema.parse(next)).toEqual(next);
});

test('relinking an asset restores its matching missing embedded ICC resource', () => {
  const project = makeProject();
  const existingProfile = project.profiles[0]!;
  const existingAsset = project.assets[0]!;
  if (existingProfile.relinkState !== 'linked' || existingAsset.relinkState !== 'linked') {
    throw new Error('Test project resources must start linked');
  }
  project.profiles = [{ ...existingProfile, relinkState: 'missing' }];
  const replacement = { ...existingAsset, relinkState: 'linked' as const };
  const restoredProfile = { ...existingProfile, relinkState: 'linked' as const };

  const next = replaceProjectAsset(project, replacement, restoredProfile);

  expect(next.profiles[0]).toEqual(restoredProfile);
  expect(next.items[0]?.placement?.assetId).toBe(replacement.id);
  expect(ProjectDocumentSchema.parse(next)).toEqual(next);
});

test('relinks an ICC descriptor without changing its project references', () => {
  const project = makeProject();
  const existing = project.profiles[0]!;
  if (existing.relinkState !== 'linked') throw new Error('Test ICC must start linked');
  project.profiles = [{ ...existing, relinkState: 'missing' }];
  const linked = { ...existing, relinkState: 'linked' as const };

  const next = replaceProjectProfile(project, linked);

  expect(next.profiles[0]).toEqual(linked);
  expect(next.assets[0]?.iccProfileResourceId).toBe(linked.id);
  expect(next.colorManagement.inputProfileAssignments['asset-1']).toBe(linked.id);
});

test('adds a standalone ICC and merges an identical missing descriptor', () => {
  const project = makeProject();
  const standalone = {
    id: 'icc-standalone',
    name: 'Standalone RGB',
    sha256: 'b'.repeat(64),
    byteLength: 512,
    colorSpace: 'rgb' as const,
    relinkState: 'linked' as const,
    blobKey: `profile:${'b'.repeat(64)}`,
  };
  const added = addProjectProfile(project, standalone);
  expect(added.profiles.at(-1)).toEqual(standalone);

  const missing = {
    ...added,
    profiles: added.profiles.map((profile) =>
      profile.id === standalone.id ? { ...profile, relinkState: 'missing' as const } : profile,
    ),
  };
  expect(addProjectProfile(missing, standalone).profiles.at(-1)).toEqual(standalone);
});
