import { createStore } from 'zustand/vanilla';

export interface ExportProgressState {
  status: 'idle' | 'running' | 'failed' | 'completed';
  progress: number;
  stage?: string;
}

export interface WorkspaceStoreState {
  selectedItemIds: string[];
  zoom: number;
  snapEnabled: boolean;
  nudgeStepMm: number;
  imageEditItemId: string | undefined;
  exportProgress: ExportProgressState;
  selectItems(itemIds: readonly string[]): void;
  setZoom(zoom: number): void;
  setSnapEnabled(enabled: boolean): void;
  setNudgeStepMm(stepMm: number): void;
  setImageEditItemId(itemId: string | undefined): void;
  setExportProgress(progress: ExportProgressState): void;
}

export const createWorkspaceStore = () =>
  createStore<WorkspaceStoreState>((set) => ({
    selectedItemIds: [],
    zoom: 1,
    snapEnabled: true,
    nudgeStepMm: 0.1,
    imageEditItemId: undefined,
    exportProgress: { status: 'idle', progress: 0 },
    selectItems: (itemIds) => set({ selectedItemIds: [...new Set(itemIds)] }),
    setZoom: (zoom) => {
      if (!Number.isFinite(zoom) || zoom <= 0)
        throw new RangeError('Workspace zoom must be positive');
      set({ zoom });
    },
    setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
    setNudgeStepMm: (nudgeStepMm) => {
      if (!Number.isFinite(nudgeStepMm) || nudgeStepMm <= 0) {
        throw new RangeError('Workspace nudge step must be finite and positive');
      }
      set({ nudgeStepMm });
    },
    setImageEditItemId: (imageEditItemId) => set({ imageEditItemId }),
    setExportProgress: (exportProgress) => {
      if (
        !Number.isFinite(exportProgress.progress) ||
        exportProgress.progress < 0 ||
        exportProgress.progress > 1
      ) {
        throw new RangeError('Export progress must be between zero and one');
      }
      set({ exportProgress });
    },
  }));
