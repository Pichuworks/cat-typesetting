import { ProjectDocumentSchema } from '@/domain/project';
import { getImpositionBoxMm } from '@/geometry/boxes';
import { layoutFixedSize } from '../../layout/fixed-size';
import { layoutMixedSize } from '../../layout/mixed-size';
import { makeProject } from '../../tests/builders';
import { describe, expect, test } from 'vitest';
import { HISTORY_LIMIT } from './history';
import { createProjectStore } from './project-store';
import { createWorkspaceStore } from './workspace-store';

const findItem = (store: ReturnType<typeof createProjectStore>, itemId: string) => {
  const item = store.getState().project.items.find((candidate) => candidate.id === itemId);
  if (item === undefined) throw new Error(`Missing test item ${itemId}`);
  return item;
};

test('coalesces a drag into one undo entry', () => {
  const store = createProjectStore(makeProject());
  const initialX = findItem(store, 'item-1').trimBoxMm.x;
  store.getState().beginTransaction('move-items');
  store.getState().moveItems(['item-1'], 0.1, 0);
  store.getState().moveItems(['item-1'], 0.2, 0);
  store.getState().commitTransaction();
  expect(store.getState().history.past).toHaveLength(1);
  expect(findItem(store, 'item-1').trimBoxMm.x).toBeCloseTo(initialX + 0.3, 10);
  store.getState().undo();
  expect(findItem(store, 'item-1').trimBoxMm.x).toBe(initialX);
  store.getState().redo();
  expect(findItem(store, 'item-1').trimBoxMm.x).toBeCloseTo(initialX + 0.3, 10);
});

test('records a multi-item alignment as one undoable history entry', () => {
  const project = makeProject();
  project.items.push({
    ...project.items[0]!,
    id: 'item-2',
    trimBoxMm: { ...project.items[0]!.trimBoxMm, x: 40 },
    placement: project.items[0]!.placement && {
      ...project.items[0]!.placement,
      frameMm: { ...project.items[0]!.placement.frameMm, x: 40 },
    },
  });
  const store = createProjectStore(project);
  store.getState().alignItems(['item-1', 'item-2'], 'left');
  expect(store.getState().project.items.map((item) => item.trimBoxMm.x)).toEqual([10, 10]);
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(store.getState().project.items.map((item) => item.trimBoxMm.x)).toEqual([10, 40]);
});

test('coalesces continuous image slider changes into one undo entry', () => {
  const store = createProjectStore(makeProject());
  const initialZoom = findItem(store, 'item-1').placement?.zoom;
  store.getState().beginTransaction('image-placement');
  store.getState().setImagePlacementControls('item-1', { zoom: 1.1 });
  store.getState().setImagePlacementControls('item-1', { zoom: 1.2 });
  store.getState().setImagePlacementControls('item-1', { zoom: 1.3 });
  store.getState().commitTransaction();

  expect(store.getState().history.past).toHaveLength(1);
  expect(findItem(store, 'item-1').placement?.zoom).toBe(1.3);
  store.getState().undo();
  expect(findItem(store, 'item-1').placement?.zoom).toBe(initialZoom);
});

test('coalesces direct image-content dragging without changing Trim geometry', () => {
  const store = createProjectStore(makeProject());
  const before = findItem(store, 'item-1');
  const trimBefore = { ...before.trimBoxMm };
  const offsetBefore = {
    x: before.placement?.offsetX ?? 0,
    y: before.placement?.offsetY ?? 0,
  };
  store.getState().beginTransaction('image-content');
  store.getState().moveImageContent('item-1', 1.25, -0.5);
  store.getState().moveImageContent('item-1', 0.75, 1.5);
  store.getState().commitTransaction();

  expect(store.getState().history.past).toHaveLength(1);
  expect(findItem(store, 'item-1').trimBoxMm).toEqual(trimBefore);
  expect(findItem(store, 'item-1').placement).toMatchObject({
    offsetX: offsetBefore.x + 2,
    offsetY: offsetBefore.y + 1,
  });
  store.getState().undo();
  expect(findItem(store, 'item-1').placement).toMatchObject({
    offsetX: offsetBefore.x,
    offsetY: offsetBefore.y,
  });
});

test('coalesces visual crop resizing into one undoable image-crop transaction', () => {
  const store = createProjectStore(makeProject());
  const initial = store.getState().project;
  store.getState().beginTransaction('image-crop');
  store.getState().setImageCrop('item-1', { x: 0, y: 0, width: 0.9, height: 0.9 });
  store.getState().setImageCrop('item-1', { x: 0, y: 0, width: 0.8, height: 0.7 });
  store.getState().commitTransaction();

  expect(store.getState().history.past).toHaveLength(1);
  expect(findItem(store, 'item-1').placement?.crop).toEqual({
    x: 0,
    y: 0,
    width: 0.8,
    height: 0.7,
  });
  expect(findItem(store, 'item-1').trimBoxMm).toEqual(initial.items[0]?.trimBoxMm);
  store.getState().undo();
  expect(store.getState().project).toEqual(initial);
  store.getState().redo();
  expect(findItem(store, 'item-1').placement?.crop).toEqual({
    x: 0,
    y: 0,
    width: 0.8,
    height: 0.7,
  });
});

test('records item asset replacement as one undoable content command', () => {
  const project = makeProject();
  project.assets.push({
    ...project.assets[0]!,
    id: 'asset-2',
    name: 'replacement.png',
    blobKey: 'asset:asset-2',
  });
  const store = createProjectStore(project);
  const geometry = { ...findItem(store, 'item-1').trimBoxMm };

  store.getState().setItemAsset('item-1', 'asset-2');
  expect(findItem(store, 'item-1').placement?.assetId).toBe('asset-2');
  expect(findItem(store, 'item-1').trimBoxMm).toEqual(geometry);
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(findItem(store, 'item-1').placement?.assetId).toBe('asset-1');
  store.getState().redo();
  expect(findItem(store, 'item-1').placement?.assetId).toBe('asset-2');
});

test('centres a product in the Imposition Box as one undoable command', () => {
  const store = createProjectStore(makeProject());
  const before = { ...findItem(store, 'item-1').trimBoxMm };
  const box = getImpositionBoxMm(store.getState().project);

  store.getState().centerItemsInImposition(['item-1'], 'horizontal');
  const centered = findItem(store, 'item-1').trimBoxMm;
  expect(centered.x + centered.width / 2).toBeCloseTo(box.x + box.width / 2);
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(findItem(store, 'item-1').trimBoxMm).toEqual(before);
});

test('records PPI threshold configuration as one undoable project command', () => {
  const store = createProjectStore(makeProject());
  store.getState().setPpiThresholds({ high: 500, normal: 250, low: 150 });
  expect(store.getState().project.ppiThresholds).toEqual({ high: 500, normal: 250, low: 150 });
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(store.getState().project.ppiThresholds).toEqual({ high: 600, normal: 300, low: 200 });
});

test('records project renaming without changing production data', () => {
  const project = makeProject();
  const store = createProjectStore(project);
  store.getState().setProjectName('Client reprint');
  expect(store.getState().project.name).toBe('Client reprint');
  expect(store.getState().project.items).toEqual(project.items);
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(store.getState().project.name).toBe(project.name);
});

test('creates and applies an optimized layout as one undoable command', () => {
  const store = createProjectStore(makeProject());
  const initial = store.getState().project;
  const result = layoutFixedSize({
    boundsMm: { x: 3, y: 3, width: 204, height: 291 },
    trimWidthMm: 100,
    trimHeightMm: 148,
    quantity: 3,
    gapMm: 3,
    allowRotation: true,
    allowScaleDown: false,
  });
  const ids = store.getState().createOptimizedProducts(
    {
      trimWidthMm: 100,
      trimHeightMm: 148,
      quantity: 3,
      bleedMm: 0,
      safeMm: 5,
      gapMm: 3,
      allowRotation: true,
      allowScaleDown: false,
      assetShortagePolicy: 'cycle',
    },
    result,
    'fixed-size-maximum-quantity',
  );
  expect(ids).toHaveLength(3);
  expect(store.getState().project.items.map((item) => item.id)).toEqual(ids);
  expect(store.getState().project.layoutRequest.mode).toBe('fixed-size-maximum-quantity');
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(store.getState().project).toEqual(initial);
});

test('applies fixed layout parameters as one undoable history entry', () => {
  const store = createProjectStore(makeProject());
  const initial = store.getState().project;
  const spec = {
    trimWidthMm: 100,
    trimHeightMm: 148,
    quantity: 1,
    bleedMm: 1,
    safeMm: 4,
    gapMm: 3,
    allowRotation: true,
    allowScaleDown: false,
    assetShortagePolicy: 'cycle' as const,
  };
  const result = layoutFixedSize({
    boundsMm: getImpositionBoxMm(initial),
    trimWidthMm: spec.trimWidthMm,
    trimHeightMm: spec.trimHeightMm,
    quantity: spec.quantity,
    gapMm: spec.gapMm,
    allowRotation: spec.allowRotation,
    allowScaleDown: spec.allowScaleDown,
    itemIds: initial.items.map((item) => item.id),
  });

  store.getState().applyFixedLayout(result, spec);
  const applied = store.getState().project;
  expect(store.getState().history.past).toHaveLength(1);
  expect(applied.layoutRequest).toMatchObject({
    mode: 'fixed-size-fixed-quantity',
    gapMm: 3,
    spacingStrategy: 'independent-bleed',
  });
  expect(applied.items[0]).toMatchObject({
    bleedInsetsMm: { top: 1, right: 1, bottom: 1, left: 1 },
    safeInsetsMm: { top: 4, right: 4, bottom: 4, left: 4 },
    trimBoxMm: result.placements[0]?.rectMm,
  });

  store.getState().undo();
  expect(store.getState().project).toEqual(initial);
  store.getState().redo();
  expect(store.getState().project).toEqual(applied);
});

test('creates and applies a mixed layout as one undoable command', () => {
  const store = createProjectStore(makeProject());
  const initial = store.getState().project;
  const groups = [
    {
      id: 'postcards',
      name: '明信片',
      trimWidthMm: 100,
      trimHeightMm: 148,
      quantity: 2,
      allowRotation: true,
    },
    {
      id: 'cards',
      name: '小卡',
      trimWidthMm: 50,
      trimHeightMm: 70,
      quantity: 4,
      allowRotation: true,
    },
  ];
  const result = layoutMixedSize({
    boundsMm: { x: 3, y: 3, width: 204, height: 291 },
    groups,
    gapMm: 0,
    optimization: 'cut-efficiency',
  });
  const ids = store.getState().createMixedProducts(
    {
      groups,
      optimization: 'cut-efficiency',
      bleedMm: 0,
      safeMm: 5,
      gapMm: 0,
      assetShortagePolicy: 'cycle',
    },
    result,
  );
  expect(ids).toHaveLength(6);
  expect(store.getState().project.items.map((item) => item.quantityGroupId)).toEqual([
    'postcards',
    'postcards',
    'cards',
    'cards',
    'cards',
    'cards',
  ]);
  expect(store.getState().project.layoutRequest.mode).toBe('mixed-size');
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(store.getState().project).toEqual(initial);
});

test('persists guide edits as commands and coalesces a drag transaction', () => {
  const store = createProjectStore(makeProject());
  const guideId = store.getState().addGuide('vertical', 42);
  expect(guideId).not.toBe('');
  expect(store.getState().project.guidesMm).toEqual([
    { id: guideId, axis: 'vertical', positionMm: 42, locked: false },
  ]);

  store.getState().beginTransaction('guide-position');
  store.getState().setGuidePosition(guideId, 43);
  store.getState().setGuidePosition(guideId, 44);
  store.getState().commitTransaction();
  expect(store.getState().history.past).toHaveLength(2);
  expect(store.getState().project.guidesMm[0]?.positionMm).toBe(44);

  store.getState().setGuideLocked(guideId, true);
  const locked = store.getState().project;
  store.getState().setGuidePosition(guideId, 60);
  store.getState().deleteGuide(guideId);
  expect(store.getState().project).toEqual(locked);

  store.getState().setGuideLocked(guideId, false);
  store.getState().deleteGuide(guideId);
  expect(store.getState().project.guidesMm).toEqual([]);
  store.getState().undo();
  expect(store.getState().project.guidesMm[0]).toMatchObject({
    id: guideId,
    positionMm: 44,
    locked: false,
  });
});

test('clamps persistent guides when applying a smaller paper profile', () => {
  const project = makeProject();
  project.guidesMm = [
    { id: 'guide-x', axis: 'vertical', positionMm: 200, locked: true },
    { id: 'guide-y', axis: 'horizontal', positionMm: 290, locked: false },
  ];
  const store = createProjectStore(project);
  const profile = {
    ...project.printProfile,
    paper: { id: 'small', name: 'Small', widthMm: 100, heightMm: 150 },
  };
  store.getState().setPrintProfile(profile);
  expect(store.getState().project.guidesMm.map((guide) => guide.positionMm)).toEqual([100, 150]);
});

test('applies and undoes a print profile output recipe as one project command', () => {
  const store = createProjectStore(makeProject());
  const initial = store.getState().project;
  store.getState().setPrintProfile({
    ...initial.printProfile,
    outputRecipe: { canvas: 'full-sheet-pdf', downstreamScaling: 'actual-size' },
  });
  expect(store.getState().project.export).toMatchObject({ format: 'pdf', range: 'paper-box' });
  expect(store.getState().history.past).toHaveLength(1);
  store.getState().undo();
  expect(store.getState().project).toEqual(initial);
});

test('cancels a transaction without adding history', () => {
  const store = createProjectStore(makeProject());
  const initial = findItem(store, 'item-1').trimBoxMm;
  store.getState().beginTransaction('resize-item');
  store.getState().resizeItem('item-1', { width: 120, height: 160 });
  store.getState().cancelTransaction();
  expect(store.getState().history.past).toHaveLength(0);
  expect(findItem(store, 'item-1').trimBoxMm).toEqual(initial);
});

test('discards redo history after a new edit', () => {
  const store = createProjectStore(makeProject());
  store.getState().moveItems(['item-1'], 1, 0);
  store.getState().moveItems(['item-1'], 1, 0);
  store.getState().undo();
  expect(store.getState().history.future).toHaveLength(1);
  store.getState().resizeItem('item-1', { width: 110, height: 140 });
  expect(store.getState().history.future).toHaveLength(0);
});

test('caps validated project snapshots at the history limit', () => {
  const store = createProjectStore(makeProject());
  for (let index = 0; index < HISTORY_LIMIT + 20; index += 1) {
    store.getState().moveItems(['item-1'], 0.1, 0);
  }
  expect(store.getState().history.past).toHaveLength(HISTORY_LIMIT);
  expect(ProjectDocumentSchema.safeParse(store.getState().project).success).toBe(true);
  expect(
    store
      .getState()
      .history.past.every((entry) => ProjectDocumentSchema.safeParse(entry.project).success),
  ).toBe(true);
});

describe('undoable project commands', () => {
  test('records an aspect-ratio lock change as an undoable project command', () => {
    const store = createProjectStore(makeProject());
    expect(findItem(store, 'item-1').aspectRatioLocked).toBe(true);

    store.getState().setItemAspectRatioLocked('item-1', false);
    expect(findItem(store, 'item-1').aspectRatioLocked).toBe(false);
    expect(store.getState().history.past).toHaveLength(1);

    store.getState().undo();
    expect(findItem(store, 'item-1').aspectRatioLocked).toBe(true);
  });

  test('adds asset metadata and its ICC profile in one undoable history entry', () => {
    const store = createProjectStore(makeProject());
    const initial = store.getState().project;
    store.getState().addAsset(
      {
        id: 'asset-2',
        name: 'second-photo.tif',
        mimeType: 'image/tiff',
        widthPx: 4800,
        heightPx: 7200,
        colorModel: 'rgb',
        bitsPerSample: 16,
        hasEmbeddedIcc: true,
        iccProfileResourceId: 'profile-2',
        relinkState: 'linked',
        blobKey: 'asset:second-photo',
      },
      {
        id: 'profile-2',
        name: 'Second embedded profile',
        sha256: 'b'.repeat(64),
        byteLength: 256,
        colorSpace: 'rgb',
        relinkState: 'linked',
        blobKey: 'profile:second-photo',
      },
    );

    expect(store.getState().history.past).toHaveLength(1);
    expect(store.getState().project.assets.at(-1)?.id).toBe('asset-2');
    expect(store.getState().project.profiles.at(-1)?.id).toBe('profile-2');
    store.getState().undo();
    expect(store.getState().project).toEqual(initial);
  });

  test('reuses an existing ICC resource when importing another asset with the same profile', () => {
    const store = createProjectStore(makeProject());
    const existingProfile = store.getState().project.profiles[0]!;
    store.getState().addAsset(
      {
        id: 'asset-2',
        name: 'same-profile.tif',
        mimeType: 'image/tiff',
        widthPx: 2400,
        heightPx: 3600,
        iccProfileResourceId: existingProfile.id,
        relinkState: 'linked',
        blobKey: 'asset:same-profile',
      },
      { ...existingProfile, name: 'Embedded copy' },
    );

    expect(store.getState().project.assets).toHaveLength(2);
    expect(store.getState().project.profiles).toEqual([existingProfile]);
    expect(store.getState().history.past).toHaveLength(1);
  });

  test('relinks a missing ICC resource as one undoable project command', () => {
    const project = makeProject();
    const existing = project.profiles[0]!;
    if (existing.relinkState !== 'linked') throw new Error('Test ICC must start linked');
    project.profiles = [{ ...existing, relinkState: 'missing' }];
    const store = createProjectStore(project);

    store.getState().replaceProfile({ ...existing, relinkState: 'linked' });
    expect(store.getState().project.profiles[0]?.relinkState).toBe('linked');
    expect(store.getState().history.past).toHaveLength(1);

    store.getState().undo();
    expect(store.getState().project.profiles[0]?.relinkState).toBe('missing');
  });

  test('adds a standalone ICC and selects it for TIFF through undoable commands', () => {
    const store = createProjectStore(makeProject());
    const profile = {
      id: 'icc-output',
      name: 'Output RGB',
      sha256: 'b'.repeat(64),
      byteLength: 512,
      colorSpace: 'rgb' as const,
      relinkState: 'linked' as const,
      blobKey: `profile:${'b'.repeat(64)}`,
    };
    store.getState().addProfile(profile);
    store.getState().setExportFormat('tiff');
    store.getState().setExportOutputProfile(profile.id);

    const selected = store.getState().project.export;
    if (selected.format !== 'tiff') throw new Error('Expected TIFF export');
    expect(selected.outputProfileResourceId).toBe(profile.id);
    expect(store.getState().history.past).toHaveLength(3);
    store.getState().undo();
    const restored = store.getState().project.export;
    if (restored.format !== 'tiff') throw new Error('Expected TIFF export');
    expect(restored.outputProfileResourceId).toBe('builtin-srgb');
  });

  test('undoes and redoes logical asset deletion without losing product geometry', () => {
    const store = createProjectStore(makeProject());
    const initial = store.getState().project;
    store.getState().deleteAsset('asset-1');
    expect(store.getState().project.assets).toHaveLength(0);
    expect(store.getState().project.items[0]?.placement).toBeUndefined();

    store.getState().undo();
    expect(store.getState().project).toEqual(initial);
    store.getState().redo();
    expect(store.getState().project.assets).toHaveLength(0);
  });

  test('undoes and redoes an asset input-profile assignment', () => {
    const project = makeProject();
    project.assets = [
      { ...project.assets[0]!, colorModel: 'cmyk', iccProfileResourceId: undefined },
    ];
    project.profiles = [{ ...project.profiles[0]!, colorSpace: 'cmyk' }];
    project.colorManagement.inputProfileAssignments = {};
    const store = createProjectStore(project);

    store.getState().setAssetInputProfile('asset-1', 'profile-1');
    expect(store.getState().project.colorManagement.inputProfileAssignments).toEqual({
      'asset-1': 'profile-1',
    });
    expect(store.getState().history.past).toHaveLength(1);
    store.getState().undo();
    expect(store.getState().project.colorManagement.inputProfileAssignments).toEqual({});
    store.getState().redo();
    expect(store.getState().project.colorManagement.inputProfileAssignments).toEqual({
      'asset-1': 'profile-1',
    });
  });

  test('records required project commands independently', () => {
    const store = createProjectStore(makeProject());
    const initial = store.getState().project;
    store.getState().setCropMarks({ ...initial.cropMarks, lengthMm: 4 });
    store.getState().setImageCrop('item-1', { x: 0.1, y: 0.1, width: 0.8, height: 0.8 });
    store.getState().setPrintProfile({ ...initial.printProfile, name: 'Measured P708' });
    store.getState().setItemBleed(['item-1'], { top: 2, right: 2, bottom: 2, left: 2 });
    store.getState().setItemSafe(['item-1'], { top: 4, right: 4, bottom: 4, left: 4 });
    store.getState().setImpositionInsets({ top: 1, right: 1, bottom: 1, left: 1 });
    store.getState().rotateItems(['item-1']);
    store.getState().applyLayout(
      layoutFixedSize({
        boundsMm: { x: 3, y: 3, width: 204, height: 291 },
        trimWidthMm: 100,
        trimHeightMm: 148,
        quantity: 1,
        gapMm: 0,
        allowRotation: false,
        allowScaleDown: false,
      }),
    );
    store.getState().addItem({ ...initial.items[0]!, id: 'item-2', name: 'Second' });
    store.getState().deleteItems(['item-2']);
    expect(store.getState().history.past).toHaveLength(10);
    for (let index = 0; index < 10; index += 1) store.getState().undo();
    expect(store.getState().project).toEqual(initial);
  });
});

test('keeps workspace-only state outside project history', () => {
  const projectStore = createProjectStore(makeProject());
  const workspaceStore = createWorkspaceStore();
  workspaceStore.getState().selectItems(['item-1']);
  workspaceStore.getState().setZoom(1.5);
  workspaceStore.getState().setSnapEnabled(false);
  workspaceStore.getState().setNudgeStepMm(0.25);
  workspaceStore.getState().setImageEditItemId('item-1');
  workspaceStore
    .getState()
    .setExportProgress({ status: 'running', progress: 0.4, stage: 'encode' });
  expect(projectStore.getState().history.past).toHaveLength(0);
  expect(workspaceStore.getState()).toMatchObject({
    selectedItemIds: ['item-1'],
    zoom: 1.5,
    snapEnabled: false,
    nudgeStepMm: 0.25,
    imageEditItemId: 'item-1',
  });
});

test('locked products reject geometry, rotation, and deletion commands', () => {
  const project = makeProject();
  project.items[0] = { ...project.items[0]!, locked: true };
  const store = createProjectStore(project);
  const initial = store.getState().project;
  store.getState().moveItems(['item-1'], 10, 10);
  store.getState().resizeItem('item-1', { width: 50, height: 50 });
  store.getState().setItemRect('item-1', { x: 20, y: 20, width: 80, height: 120 });
  store.getState().rotateItems(['item-1']);
  store.getState().deleteItems(['item-1']);
  expect(store.getState().project).toEqual(initial);
  expect(store.getState().history.past).toHaveLength(0);
});

test('duplicates products and edits their lock state as independent undoable commands', () => {
  const store = createProjectStore(makeProject());
  const duplicated = store.getState().duplicateItems(['item-1']);
  expect(duplicated).toHaveLength(1);
  expect(store.getState().project.items).toHaveLength(2);
  store.getState().setItemLocked(duplicated[0]!, true);
  expect(store.getState().project.items[1]!.locked).toBe(true);
  expect(store.getState().history.past).toHaveLength(2);
  store.getState().undo();
  expect(store.getState().project.items[1]!.locked).toBe(false);
  store.getState().undo();
  expect(store.getState().project.items).toHaveLength(1);
});
