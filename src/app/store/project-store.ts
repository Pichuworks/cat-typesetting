import type { CropMarkSpec, LayoutResult } from '@/domain/layout';
import type { InsetsMm } from '@/domain/common';
import type { PrintConditionProfile } from '@/domain/print-profile';
import type { PpiThresholds } from '@/domain/ppi';
import type {
  AssetRecord,
  IccProfileResource,
  NormalizedCrop,
  ProductItem,
  ProjectDocument,
} from '@/domain/project';
import { createStore } from 'zustand/vanilla';
import {
  addProjectItem,
  addProjectGuide,
  alignProjectItems,
  addProjectAsset,
  addProjectProfile,
  deleteProjectAsset,
  applyFixedLayoutToProject,
  applyLayoutToProject,
  createFixedProjectProducts,
  createMixedProjectProducts,
  createOptimizedFixedProjectProducts,
  centerProjectItemsInImposition,
  deleteProjectItems,
  deleteProjectGuide,
  duplicateProjectItems,
  distributeProjectItems,
  moveProjectItems,
  moveImageContent,
  replaceCropMarks,
  replaceImpositionInsets,
  replacePrintProfile,
  replaceProjectAsset,
  replaceProjectProfile,
  resizeProjectItem,
  setProjectItemRect,
  rotateProjectItems,
  setProjectItemAspectRatioLocked,
  setProjectItemLocked,
  setProjectGuideLocked,
  setProjectGuidePosition,
  updateItemBleed,
  updateItemSafe,
  updateImageCrop,
  updateImagePlacementControls,
  replaceExportFormat,
  replaceExportPpi,
  replaceExportRange,
  replaceExportOutputProfile,
  replaceAssetInputProfile,
  replaceItemAsset,
  replacePpiThresholds,
  replaceProjectName,
} from '../commands/project-commands';
import type { AlignmentMode, CenterAxis } from '@/editor/alignment';
import type {
  FixedProductCreationSpec,
  ImagePlacementControls,
  MixedProductCreationSpec,
  OptimizedFixedLayoutMode,
} from '../commands/project-commands';
import type { GuideSpec } from '@/domain/project';
import {
  appendPastEntry,
  createProjectSnapshot,
  projectsEqual,
  type ProjectHistory,
  type ProjectTransaction,
} from './history';

type ProjectUpdater = (project: ProjectDocument) => ProjectDocument;

export interface ProjectStoreState {
  project: ProjectDocument;
  history: ProjectHistory;
  transaction: ProjectTransaction | undefined;
  beginTransaction(label: string): void;
  commitTransaction(): void;
  cancelTransaction(): void;
  updateProject(label: string, updater: ProjectUpdater): void;
  setProjectName(name: string): void;
  moveItems(itemIds: readonly string[], dxMm: number, dyMm: number): void;
  moveImageContent(itemId: string, dxMm: number, dyMm: number): void;
  alignItems(itemIds: readonly string[], mode: AlignmentMode): void;
  centerItemsInImposition(itemIds: readonly string[], axis: CenterAxis): void;
  distributeItems(itemIds: readonly string[], axis: 'horizontal' | 'vertical'): void;
  resizeItem(itemId: string, size: { width: number; height: number }): void;
  setItemRect(itemId: string, rect: { x: number; y: number; width: number; height: number }): void;
  rotateItems(itemIds: readonly string[]): void;
  setItemAspectRatioLocked(itemId: string, locked: boolean): void;
  setItemLocked(itemId: string, locked: boolean): void;
  duplicateItems(itemIds: readonly string[]): string[];
  addItem(item: ProductItem): void;
  addGuide(axis: GuideSpec['axis'], positionMm: number): string;
  setGuidePosition(guideId: string, positionMm: number): void;
  setGuideLocked(guideId: string, locked: boolean): void;
  deleteGuide(guideId: string): void;
  addAsset(asset: AssetRecord, profile?: IccProfileResource): void;
  replaceAsset(asset: AssetRecord, profile?: IccProfileResource): void;
  replaceProfile(profile: IccProfileResource): void;
  addProfile(profile: IccProfileResource): void;
  deleteAsset(assetId: string): void;
  createFixedProducts(spec: FixedProductCreationSpec): void;
  createOptimizedProducts(
    spec: FixedProductCreationSpec,
    result: LayoutResult,
    mode: OptimizedFixedLayoutMode,
  ): string[];
  createMixedProducts(spec: MixedProductCreationSpec, result: LayoutResult): string[];
  deleteItems(itemIds: readonly string[]): void;
  setPrintProfile(profile: PrintConditionProfile): void;
  setCropMarks(spec: CropMarkSpec): void;
  setImpositionInsets(insets: InsetsMm): void;
  setItemBleed(itemIds: readonly string[], insets: InsetsMm): void;
  setItemSafe(itemIds: readonly string[], insets: InsetsMm): void;
  setImageCrop(itemId: string, crop: NormalizedCrop): void;
  setItemAsset(itemId: string, assetId: string | undefined): void;
  setImagePlacementControls(itemId: string, patch: Partial<ImagePlacementControls>): void;
  setExportFormat(format: 'jpeg' | 'png' | 'pdf' | 'tiff'): void;
  setExportPpi(ppi: number): void;
  setPpiThresholds(thresholds: PpiThresholds): void;
  setExportRange(range: 'printable-box' | 'paper-box'): void;
  setExportOutputProfile(profileId: string): void;
  setAssetInputProfile(assetId: string, profileId: string | undefined): void;
  applyLayout(result: LayoutResult): void;
  applyFixedLayout(result: LayoutResult, spec: FixedProductCreationSpec): void;
  undo(): void;
  redo(): void;
  replaceProject(project: ProjectDocument): void;
}

const requireLabel = (label: string) => {
  const normalized = label.trim();
  if (normalized.length === 0) throw new RangeError('History label must not be empty');
  return normalized;
};

export const createProjectStore = (initialProject: ProjectDocument) =>
  createStore<ProjectStoreState>((set, get) => {
    const apply = (label: string, updater: ProjectUpdater) => {
      const state = get();
      const project = createProjectSnapshot(updater(state.project));
      if (projectsEqual(project, state.project)) return;
      if (state.transaction !== undefined) {
        set({ project });
        return;
      }
      set({
        project,
        history: {
          past: appendPastEntry(state.history.past, {
            label: requireLabel(label),
            project: createProjectSnapshot(state.project),
          }),
          future: [],
        },
      });
    };

    return {
      project: createProjectSnapshot(initialProject),
      history: { past: [], future: [] },
      transaction: undefined,
      beginTransaction(label) {
        const state = get();
        if (state.transaction !== undefined)
          throw new Error('A project transaction is already active');
        set({
          transaction: {
            label: requireLabel(label),
            before: createProjectSnapshot(state.project),
          },
        });
      },
      commitTransaction() {
        const state = get();
        const transaction = state.transaction;
        if (transaction === undefined) return;
        if (projectsEqual(transaction.before, state.project)) {
          set({ transaction: undefined });
          return;
        }
        set({
          transaction: undefined,
          history: {
            past: appendPastEntry(state.history.past, {
              label: transaction.label,
              project: transaction.before,
            }),
            future: [],
          },
        });
      },
      cancelTransaction() {
        const transaction = get().transaction;
        if (transaction === undefined) return;
        set({ project: transaction.before, transaction: undefined });
      },
      updateProject: apply,
      setProjectName: (name) =>
        apply('project-name', (project) => replaceProjectName(project, name)),
      moveItems: (itemIds, dxMm, dyMm) =>
        apply('move-items', (project) => moveProjectItems(project, itemIds, dxMm, dyMm)),
      moveImageContent: (itemId, dxMm, dyMm) =>
        apply('image-content', (project) => moveImageContent(project, itemId, dxMm, dyMm)),
      alignItems: (itemIds, mode) =>
        apply('align-items', (project) => alignProjectItems(project, itemIds, mode)),
      centerItemsInImposition: (itemIds, axis) =>
        apply('center-items-imposition', (project) =>
          centerProjectItemsInImposition(project, itemIds, axis),
        ),
      distributeItems: (itemIds, axis) =>
        apply('distribute-items', (project) => distributeProjectItems(project, itemIds, axis)),
      resizeItem: (itemId, size) =>
        apply('resize-item', (project) => resizeProjectItem(project, itemId, size)),
      setItemRect: (itemId, rect) =>
        apply('item-geometry', (project) => setProjectItemRect(project, itemId, rect)),
      rotateItems: (itemIds) =>
        apply('rotate-items', (project) => rotateProjectItems(project, itemIds)),
      setItemAspectRatioLocked: (itemId, locked) =>
        apply('aspect-ratio-lock', (project) =>
          setProjectItemAspectRatioLocked(project, itemId, locked),
        ),
      setItemLocked: (itemId, locked) =>
        apply('item-lock', (project) => setProjectItemLocked(project, itemId, locked)),
      duplicateItems: (itemIds) => {
        let duplicatedItemIds: string[] = [];
        apply('duplicate-items', (project) => {
          const result = duplicateProjectItems(project, itemIds);
          duplicatedItemIds = result.duplicatedItemIds;
          return result.project;
        });
        return duplicatedItemIds;
      },
      addItem: (item) => apply('add-item', (project) => addProjectItem(project, item)),
      addGuide: (axis, positionMm) => {
        let guideId = '';
        apply('add-guide', (project) => {
          const result = addProjectGuide(project, axis, positionMm);
          guideId = result.guideId;
          return result.project;
        });
        return guideId;
      },
      setGuidePosition: (guideId, positionMm) =>
        apply('guide-position', (project) => setProjectGuidePosition(project, guideId, positionMm)),
      setGuideLocked: (guideId, locked) =>
        apply('guide-lock', (project) => setProjectGuideLocked(project, guideId, locked)),
      deleteGuide: (guideId) =>
        apply('delete-guide', (project) => deleteProjectGuide(project, guideId)),
      addAsset: (asset, profile) =>
        apply('add-asset', (project) => addProjectAsset(project, asset, profile)),
      replaceAsset: (asset, profile) =>
        apply('relink-asset', (project) => replaceProjectAsset(project, asset, profile)),
      replaceProfile: (profile) =>
        apply('relink-profile', (project) => replaceProjectProfile(project, profile)),
      addProfile: (profile) =>
        apply('add-profile', (project) => addProjectProfile(project, profile)),
      deleteAsset: (assetId) =>
        apply('delete-asset', (project) => deleteProjectAsset(project, assetId)),
      createFixedProducts: (spec) =>
        apply('create-products', (project) => createFixedProjectProducts(project, spec)),
      createOptimizedProducts: (spec, result, mode) => {
        let itemIds: string[] = [];
        apply('optimized-layout', (project) => {
          const next = createOptimizedFixedProjectProducts(project, spec, result, mode);
          itemIds = next.items.map((item) => item.id);
          return next;
        });
        return itemIds;
      },
      createMixedProducts: (spec, result) => {
        let itemIds: string[] = [];
        apply('mixed-layout', (project) => {
          const next = createMixedProjectProducts(project, spec, result);
          itemIds = next.items.map((item) => item.id);
          return next;
        });
        return itemIds;
      },
      deleteItems: (itemIds) =>
        apply('delete-items', (project) => deleteProjectItems(project, itemIds)),
      setPrintProfile: (profile) =>
        apply('print-profile', (project) => replacePrintProfile(project, profile)),
      setCropMarks: (spec) => apply('crop-marks', (project) => replaceCropMarks(project, spec)),
      setImpositionInsets: (insets) =>
        apply('imposition-insets', (project) => replaceImpositionInsets(project, insets)),
      setItemBleed: (itemIds, insets) =>
        apply('item-bleed', (project) => updateItemBleed(project, itemIds, insets)),
      setItemSafe: (itemIds, insets) =>
        apply('item-safe', (project) => updateItemSafe(project, itemIds, insets)),
      setImageCrop: (itemId, crop) =>
        apply('image-crop', (project) => updateImageCrop(project, itemId, crop)),
      setItemAsset: (itemId, assetId) =>
        apply('item-asset', (project) => replaceItemAsset(project, itemId, assetId)),
      setImagePlacementControls: (itemId, patch) =>
        apply('image-placement', (project) => updateImagePlacementControls(project, itemId, patch)),
      setExportFormat: (format) =>
        apply('export-format', (project) => replaceExportFormat(project, format)),
      setExportPpi: (ppi) => apply('export-ppi', (project) => replaceExportPpi(project, ppi)),
      setPpiThresholds: (thresholds) =>
        apply('ppi-thresholds', (project) => replacePpiThresholds(project, thresholds)),
      setExportRange: (range) =>
        apply('export-range', (project) => replaceExportRange(project, range)),
      setExportOutputProfile: (profileId) =>
        apply('export-output-profile', (project) => replaceExportOutputProfile(project, profileId)),
      setAssetInputProfile: (assetId, profileId) =>
        apply('asset-input-profile', (project) =>
          replaceAssetInputProfile(project, assetId, profileId),
        ),
      applyLayout: (result) =>
        apply('automatic-layout', (project) => applyLayoutToProject(project, result)),
      applyFixedLayout: (result, spec) =>
        apply('automatic-layout', (project) => applyFixedLayoutToProject(project, result, spec)),
      undo() {
        const state = get();
        if (state.transaction !== undefined)
          throw new Error('Cannot undo during a project transaction');
        const entry = state.history.past.at(-1);
        if (entry === undefined) return;
        set({
          project: createProjectSnapshot(entry.project),
          history: {
            past: state.history.past.slice(0, -1),
            future: [
              ...state.history.future,
              { label: entry.label, project: createProjectSnapshot(state.project) },
            ],
          },
        });
      },
      redo() {
        const state = get();
        if (state.transaction !== undefined)
          throw new Error('Cannot redo during a project transaction');
        const entry = state.history.future.at(-1);
        if (entry === undefined) return;
        set({
          project: createProjectSnapshot(entry.project),
          history: {
            past: appendPastEntry(state.history.past, {
              label: entry.label,
              project: createProjectSnapshot(state.project),
            }),
            future: state.history.future.slice(0, -1),
          },
        });
      },
      replaceProject(project) {
        set({
          project: createProjectSnapshot(project),
          history: { past: [], future: [] },
          transaction: undefined,
        });
      },
    };
  });
