import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useStore } from 'zustand';
import { createDefaultProject } from '@/app/default-project';
import { renderProgressMessage, strings } from '@/app/i18n';
import { createProjectStore, type ProjectStoreState } from '@/app/store/project-store';
import { createWorkspaceStore, type WorkspaceStoreState } from '@/app/store/workspace-store';
import { useStudioRuntime } from '@/app/use-studio-runtime';
import type { ProjectDocument } from '@/domain/project';
import {
  calculateFitPageZoom,
  CanvasRulers,
  EDITOR_CSS_PX_PER_MM,
  EditorCanvas,
  type LayerVisibility,
} from '@/editor';
import { getPaperBoxMm } from '@/geometry/boxes';
import { AssetPanel } from './AssetPanel';
import { ExportDialog } from './ExportDialog';
import { GuideToolbar } from './GuideToolbar';
import { HelpDialog } from './HelpDialog';
import { ImpositionDialog } from './ImpositionDialog';
import { NewProjectDialog } from './NewProjectDialog';
import { PropertiesPanel } from './PropertiesPanel';
import { PrintProfileDialog } from './PrintProfileDialog';
import { SelectionArrangeToolbar } from './SelectionArrangeToolbar';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';

const safeFileName = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();

interface DownloadableProjectFile {
  blob: Blob;
  storage?: 'memory' | 'opfs';
  dispose?: () => Promise<void>;
}

const downloadProjectFile = (
  project: ProjectDocument,
  file: DownloadableProjectFile,
  extension: string,
) => {
  const url = URL.createObjectURL(file.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeFileName(project.name) || 'imposition'}${extension}`;
  anchor.click();
  const cleanupDelayMs = file.storage === 'opfs' ? 5 * 60 * 1000 : 0;
  setTimeout(() => {
    URL.revokeObjectURL(url);
    void file.dispose?.();
  }, cleanupDelayMs);
};

export function StudioShell({ persistenceEnabled = true }: { persistenceEnabled?: boolean }) {
  const drawerLayout = useDrawerLayout();
  const [projectStore] = useState(() => createProjectStore(createDefaultProject()));
  const [workspaceStore] = useState(() => createWorkspaceStore());
  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const projectState = useStore(projectStore);
  const workspaceState = useStore(workspaceStore);
  const runtime = useStudioRuntime(projectStore, persistenceEnabled);
  const { createPackage, createProjectJson } = runtime;
  const runtimeMessage = runtime.packageMessage ?? runtime.message;
  const [assetPanelOpen, setAssetPanelOpen] = useState(false);
  const [propertiesPanelOpen, setPropertiesPanelOpen] = useState(false);
  const [impositionOpen, setImpositionOpen] = useState(false);
  const [printProfileOpen, setPrintProfileOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const selectedItem = projectState.project.items.find((item) =>
    workspaceState.selectedItemIds.includes(item.id),
  );
  const selectedGuide = projectState.project.guidesMm.find(
    (guide) => guide.id === workspaceState.selectedGuideId,
  );
  useEffect(() => {
    if (
      workspaceState.imageEditItemId !== undefined &&
      !projectState.project.items.some(
        (item) => item.id === workspaceState.imageEditItemId && item.placement !== undefined,
      )
    ) {
      workspaceState.setImageEditItemId(undefined);
    }
  }, [projectState.project.items, workspaceState]);
  useEffect(() => {
    if (workspaceState.selectedGuideId !== undefined && selectedGuide === undefined) {
      workspaceState.selectGuide(undefined);
    }
  }, [selectedGuide, workspaceState]);
  const assets = useMemo(
    () =>
      projectState.project.assets.map((asset) => {
        const preview = runtime.previews[asset.id];
        return {
          asset,
          ...(preview !== undefined &&
            asset.relinkState === 'linked' && { objectUrl: preview.objectUrl }),
          usedCount: projectState.project.items.filter(
            (item) => item.placement?.assetId === asset.id,
          ).length,
        };
      }),
    [projectState.project.assets, projectState.project.items, runtime.previews],
  );
  const previewUrls = useMemo(() => {
    const linkedAssetIds = new Set(
      projectState.project.assets
        .filter((asset) => asset.relinkState === 'linked')
        .map((asset) => asset.id),
    );
    return Object.fromEntries(
      Object.entries(runtime.previews)
        .filter(([assetId]) => linkedAssetIds.has(assetId))
        .map(([assetId, preview]) => [assetId, preview.objectUrl]),
    );
  }, [projectState.project.assets, runtime.previews]);
  const saveProjectPackage = useCallback(() => {
    void createPackage(projectState.project).then((file) => {
      if (file !== undefined) downloadProjectFile(projectState.project, file, '.imposition.zip');
    });
  }, [createPackage, projectState.project]);
  const saveProjectJson = useCallback(() => {
    void createProjectJson(projectState.project).then((blob) => {
      if (blob !== undefined)
        downloadProjectFile(projectState.project, { blob }, '.imposition.json');
    });
  }, [createProjectJson, projectState.project]);
  useEffect(() => {
    const handleProjectShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 's') {
        event.preventDefault();
        if (!runtime.packageBusy) saveProjectPackage();
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.matches('input, textarea, select') || target.isContentEditable)
      )
        return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]') !== null) return;
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) projectStore.getState().redo();
        else projectStore.getState().undo();
        return;
      }
      if (key === 'y') {
        event.preventDefault();
        projectStore.getState().redo();
      }
    };
    window.addEventListener('keydown', handleProjectShortcut);
    return () => window.removeEventListener('keydown', handleProjectShortcut);
  }, [projectStore, runtime.packageBusy, saveProjectPackage]);

  return (
    <div className="studio-shell">
      <header className="studio-titlebar">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            PS
          </span>
          <div>
            <h1>{strings.app.name}</h1>
            <p>{projectState.project.name}</p>
          </div>
        </div>
        <span className="privacy-badge">
          <ShieldCheck size={15} />
          {strings.app.localOnly}
        </span>
      </header>
      <Toolbar
        zoom={workspaceState.zoom}
        canUndo={projectState.history.past.length > 0}
        canRedo={projectState.history.future.length > 0}
        onZoomChange={(zoom) => workspaceState.setZoom(zoom)}
        onFitPage={() => {
          const viewport = canvasViewportRef.current;
          if (viewport === null || viewport.clientWidth <= 0 || viewport.clientHeight <= 0) return;
          const paper = getPaperBoxMm(projectState.project.printProfile);
          workspaceState.setZoom(
            calculateFitPageZoom({
              viewportPx: { width: viewport.clientWidth, height: viewport.clientHeight },
              paperMm: { width: paper.width, height: paper.height },
            }),
          );
        }}
        onUndo={() => projectState.undo()}
        onRedo={() => projectState.redo()}
        onOpenLayout={() => setImpositionOpen(true)}
        onOpenPrintProfile={() => setPrintProfileOpen(true)}
        onToggleAssets={() => setAssetPanelOpen((open) => !open)}
        onToggleProperties={() => setPropertiesPanelOpen((open) => !open)}
        onExport={() => setExportOpen(true)}
        onOpenHelp={() => setHelpOpen(true)}
        projectFileBusy={runtime.packageBusy}
        projectFileCancellable={runtime.packageCancellable}
        onNewProject={() => setNewProjectOpen(true)}
        onOpenProject={(file) => void runtime.openProjectFile(file)}
        onSaveProject={saveProjectPackage}
        onSaveProjectJson={saveProjectJson}
        onCancelProjectFile={runtime.cancelPackage}
      />
      <main className="studio-workspace" aria-label={strings.app.name}>
        <AssetPanel
          open={assetPanelOpen}
          drawer={drawerLayout}
          assets={assets}
          lifecycle={runtime.lifecycle}
          importing={runtime.importing}
          message={runtime.message}
          profiles={projectState.project.profiles}
          inputProfileAssignments={projectState.project.colorManagement.inputProfileAssignments}
          onFiles={(files) => void runtime.importFiles(files)}
          onRelinkAsset={(assetId, file) => void runtime.relinkAsset(assetId, file)}
          onDeleteAsset={(assetId) => projectState.deleteAsset(assetId)}
          onChangeInputProfile={(assetId, profileId) =>
            projectState.setAssetInputProfile(assetId, profileId)
          }
          onCancelImport={runtime.cancelImport}
          onClose={() => setAssetPanelOpen(false)}
        />
        <CanvasRegion
          viewportRef={canvasViewportRef}
          projectState={projectState}
          workspaceState={workspaceState}
          previewUrls={previewUrls}
        />
        <PropertiesPanel
          open={propertiesPanelOpen}
          drawer={drawerLayout}
          project={projectState.project}
          {...(selectedItem !== undefined && { selectedItem })}
          onChangeItemRect={(item, next) => {
            if (!item.locked) projectState.setItemRect(item.id, next);
          }}
          onChangeItemAspectRatioLocked={(itemId, locked) =>
            projectState.setItemAspectRatioLocked(itemId, locked)
          }
          onChangeItemLocked={(itemId, locked) => projectState.setItemLocked(itemId, locked)}
          onDuplicateItem={(itemId) => {
            const duplicated = projectState.duplicateItems([itemId]);
            if (duplicated.length > 0) workspaceState.selectItems(duplicated);
          }}
          onRotateItem={(itemId) => projectState.rotateItems([itemId])}
          onChangeItemBleed={(itemId, insets) => projectState.setItemBleed([itemId], insets)}
          onChangeItemSafe={(itemId, insets) => projectState.setItemSafe([itemId], insets)}
          onChangeItemAsset={(itemId, assetId) => projectState.setItemAsset(itemId, assetId)}
          onChangeImagePlacement={(itemId, patch) =>
            projectState.setImagePlacementControls(itemId, patch)
          }
          onChangeImageCrop={(itemId, crop) => projectState.setImageCrop(itemId, crop)}
          onChangeCropMarks={(spec) => projectState.setCropMarks(spec)}
          onChangeProjectName={(name) => projectState.setProjectName(name)}
          onChangeImpositionInsets={(insets) => projectState.setImpositionInsets(insets)}
          onEditPrintProfile={() => setPrintProfileOpen(true)}
          onBeginImageEdit={() => projectState.beginTransaction('image-placement')}
          onCommitImageEdit={() => projectState.commitTransaction()}
          relinkingProfileId={runtime.relinkingProfileId}
          onRelinkProfile={(profileId, file) => void runtime.relinkProfile(profileId, file)}
          profileImporting={runtime.profileImporting}
          onImportProfile={(file) => void runtime.importProfile(file)}
          onCancelProfileImport={runtime.cancelProfileImport}
          onClose={() => setPropertiesPanelOpen(false)}
        />
      </main>
      <StatusBar
        project={projectState.project}
        persistenceLifecycle={runtime.lifecycle}
        {...(selectedItem !== undefined && { selectedItem })}
        {...(runtimeMessage !== undefined && { message: runtimeMessage })}
      />
      {impositionOpen && (
        <ImpositionDialog
          project={projectState.project}
          onCreate={(spec) => {
            projectState.createFixedProducts(spec);
            workspaceState.selectItems([]);
          }}
          onApplyLayout={(result, spec) => {
            projectState.applyFixedLayout(result, spec);
            workspaceState.selectItems(result.placements.map((placement) => placement.itemId));
          }}
          onCreateOptimized={(spec, result, mode) => {
            const itemIds = projectState.createOptimizedProducts(spec, result, mode);
            workspaceState.selectItems(itemIds);
          }}
          onCreateMixed={(spec, result) => {
            const itemIds = projectState.createMixedProducts(spec, result);
            workspaceState.selectItems(itemIds);
          }}
          onClose={() => setImpositionOpen(false)}
        />
      )}
      {printProfileOpen && (
        <PrintProfileDialog
          currentProfile={projectState.project.printProfile}
          persistenceEnabled={persistenceEnabled}
          onApply={(profile) => projectState.setPrintProfile(profile)}
          onClose={() => setPrintProfileOpen(false)}
        />
      )}
      {exportOpen && (
        <ExportDialog
          project={projectState.project}
          onChangeFormat={(format) => projectState.setExportFormat(format)}
          onChangePpi={(ppi) => projectState.setExportPpi(ppi)}
          onChangePpiThresholds={(thresholds) => projectState.setPpiThresholds(thresholds)}
          onChangeRange={(range) => projectState.setExportRange(range)}
          onChangeOutputProfile={(profileId) => projectState.setExportOutputProfile(profileId)}
          onProgress={(progress) =>
            workspaceState.setExportProgress(
              progress === undefined
                ? { status: 'failed', progress: 0 }
                : {
                    status: progress.progress >= 1 ? 'completed' : 'running',
                    progress: progress.progress,
                    stage: renderProgressMessage(progress.detail),
                  },
            )
          }
          onClose={() => setExportOpen(false)}
        />
      )}
      {helpOpen && <HelpDialog onClose={() => setHelpOpen(false)} />}
      {newProjectOpen && (
        <NewProjectDialog
          initialName={strings.newProject.defaultName}
          onCreate={(name) => {
            runtime.clearRuntimeResources();
            projectState.replaceProject(createDefaultProject(name));
            workspaceState.setImageEditItemId(undefined);
            workspaceState.selectGuide(undefined);
            workspaceState.selectItems([]);
            setNewProjectOpen(false);
          }}
          onClose={() => setNewProjectOpen(false)}
        />
      )}
    </div>
  );
}

function useDrawerLayout() {
  const query = '(max-width: 900px)';
  const [matches, setMatches] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return matches;
}

function CanvasRegion({
  viewportRef,
  projectState,
  workspaceState,
  previewUrls,
}: {
  viewportRef: RefObject<HTMLDivElement | null>;
  projectState: ProjectStoreState;
  workspaceState: WorkspaceStoreState;
  previewUrls: Readonly<Record<string, string>>;
}) {
  const [layers, setLayers] = useState<LayerVisibility>({
    printable: true,
    quality: true,
    imposition: true,
    trim: true,
    bleed: true,
    safe: true,
    marks: true,
    guides: true,
  });
  const paper = getPaperBoxMm(projectState.project.printProfile);
  const selectedGuide = projectState.project.guidesMm.find(
    (guide) => guide.id === workspaceState.selectedGuideId,
  );
  const selectedItems = projectState.project.items.filter((item) =>
    workspaceState.selectedItemIds.includes(item.id),
  );
  const arrangementDisabled =
    selectedItems.length !== workspaceState.selectedItemIds.length ||
    selectedItems.some((item) => item.locked);
  const toggle = (layer: keyof LayerVisibility) =>
    setLayers((current) => ({ ...current, [layer]: !current[layer] }));
  const stageStyle = {
    width: `${paper.width * EDITOR_CSS_PX_PER_MM * workspaceState.zoom}px`,
    height: `${paper.height * EDITOR_CSS_PX_PER_MM * workspaceState.zoom}px`,
  };

  return (
    <section className="canvas-region" role="region" aria-label={strings.canvas.title}>
      <div className="canvas-toolbar">
        <div className="canvas-page-summary">
          <strong>{`${projectState.project.printProfile.paper.name} ${
            projectState.project.printProfile.orientation === 'portrait'
              ? strings.properties.portrait
              : strings.printProfile.landscape
          }`}</strong>
          <span>{`${paper.width} × ${paper.height} mm`}</span>
        </div>
        <SelectionArrangeToolbar
          selectedCount={selectedItems.length}
          disabled={arrangementDisabled}
          onAlign={(mode) => projectState.alignItems(workspaceState.selectedItemIds, mode)}
          onDistribute={(axis) =>
            projectState.distributeItems(workspaceState.selectedItemIds, axis)
          }
          onCenterInImposition={(axis) =>
            projectState.centerItemsInImposition(workspaceState.selectedItemIds, axis)
          }
          onDelete={() => {
            projectState.deleteItems(workspaceState.selectedItemIds);
            workspaceState.setImageEditItemId(undefined);
            workspaceState.selectItems([]);
          }}
        />
        <GuideToolbar
          selectedGuide={selectedGuide}
          maximumMm={
            selectedGuide?.axis === 'vertical'
              ? paper.width
              : selectedGuide === undefined
                ? undefined
                : paper.height
          }
          onAdd={(axis) => {
            const guideId = projectState.addGuide(
              axis,
              axis === 'vertical' ? paper.width / 2 : paper.height / 2,
            );
            workspaceState.selectGuide(guideId);
          }}
          onBeginPositionEdit={() => projectState.beginTransaction('guide-position')}
          onChangePosition={(positionMm) => {
            if (workspaceState.selectedGuideId !== undefined)
              projectState.setGuidePosition(workspaceState.selectedGuideId, positionMm);
          }}
          onCommitPositionEdit={() => projectState.commitTransaction()}
          onCancelPositionEdit={() => projectState.cancelTransaction()}
          onToggleLocked={() => {
            if (selectedGuide !== undefined)
              projectState.setGuideLocked(selectedGuide.id, !selectedGuide.locked);
          }}
          onDelete={() => {
            if (workspaceState.selectedGuideId !== undefined) {
              projectState.deleteGuide(workspaceState.selectedGuideId);
              workspaceState.selectGuide(undefined);
            }
          }}
        />
        <div className="layer-toggles" aria-label={strings.canvas.layerToggles}>
          {(
            [
              ['printable', strings.canvas.togglePrintable],
              ['quality', strings.canvas.toggleQuality],
              ['imposition', strings.canvas.toggleImposition],
              ['trim', strings.canvas.toggleTrim],
              ['bleed', strings.canvas.toggleBleed],
              ['safe', strings.canvas.toggleSafe],
              ['marks', strings.canvas.toggleMarks],
              ['guides', strings.canvas.toggleGuides],
            ] as const
          ).map(([id, label]) => (
            <label key={id} data-layer-toggle={id}>
              <input type="checkbox" checked={layers[id]} onChange={() => toggle(id)} />
              {label}
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={workspaceState.snapEnabled}
              onChange={(event) => workspaceState.setSnapEnabled(event.currentTarget.checked)}
            />
            {strings.canvas.snap}
          </label>
          <label className="canvas-nudge-control">
            <span>{strings.canvas.nudgeStep}</span>
            <input
              aria-label={strings.canvas.nudgeStep}
              type="number"
              min="0.01"
              step="0.01"
              value={workspaceState.nudgeStepMm}
              onChange={(event) => {
                const value = event.currentTarget.valueAsNumber;
                if (Number.isFinite(value) && value > 0) workspaceState.setNudgeStepMm(value);
              }}
            />
            <span>mm</span>
          </label>
        </div>
      </div>
      <div ref={viewportRef} className="canvas-viewport">
        <div className="paper-stage" style={stageStyle}>
          <CanvasRulers
            widthMm={paper.width}
            heightMm={paper.height}
            cssPxPerMm={EDITOR_CSS_PX_PER_MM * workspaceState.zoom}
          />
          <EditorCanvas
            project={projectState.project}
            previewUrls={previewUrls}
            zoom={workspaceState.zoom}
            snapEnabled={workspaceState.snapEnabled}
            nudgeStepMm={workspaceState.nudgeStepMm}
            imageEditItemId={workspaceState.imageEditItemId}
            layers={layers}
            selectedItemIds={workspaceState.selectedItemIds}
            selectedGuideId={workspaceState.selectedGuideId}
            onSelect={(ids) => workspaceState.selectItems(ids)}
            onGuideSelect={(guideId) => workspaceState.selectGuide(guideId)}
            onBeginMove={() => projectState.beginTransaction('move-items')}
            onMove={(ids, dx, dy) => projectState.moveItems(ids, dx, dy)}
            onCommitMove={() => projectState.commitTransaction()}
            onCancelMove={() => projectState.cancelTransaction()}
            onBeginResize={() => projectState.beginTransaction('resize-item')}
            onResize={(itemId, rect) => projectState.setItemRect(itemId, rect)}
            onCommitResize={() => projectState.commitTransaction()}
            onCancelResize={() => projectState.cancelTransaction()}
            onBeginGuideMove={() => projectState.beginTransaction('guide-position')}
            onMoveGuide={(guideId, positionMm) =>
              projectState.setGuidePosition(guideId, positionMm)
            }
            onCommitGuideMove={() => projectState.commitTransaction()}
            onCancelGuideMove={() => projectState.cancelTransaction()}
            onDeleteGuide={(guideId) => projectState.deleteGuide(guideId)}
            onImageEditItemChange={(itemId) => workspaceState.setImageEditItemId(itemId)}
            onBeginImageMove={() => projectState.beginTransaction('image-content')}
            onMoveImage={(itemId, dxMm, dyMm) => projectState.moveImageContent(itemId, dxMm, dyMm)}
            onCommitImageMove={() => projectState.commitTransaction()}
            onCancelImageMove={() => projectState.cancelTransaction()}
            onBeginImageCrop={() => projectState.beginTransaction('image-crop')}
            onChangeImageCrop={(itemId, crop) => projectState.setImageCrop(itemId, crop)}
            onCommitImageCrop={() => projectState.commitTransaction()}
            onCancelImageCrop={() => projectState.cancelTransaction()}
            onAssignAsset={(itemId, assetId) => {
              projectState.setItemAsset(itemId, assetId);
              workspaceState.selectItems([itemId]);
            }}
            onDelete={(ids) => projectState.deleteItems(ids)}
            onDuplicate={(ids) => projectState.duplicateItems(ids)}
            onUndo={() => projectState.undo()}
            onRedo={() => projectState.redo()}
          />
          {projectState.project.items.length === 0 && (
            <div className="canvas-empty-state">
              <strong>{strings.canvas.emptyTitle}</strong>
              <span>{strings.canvas.emptyHint}</span>
            </div>
          )}
        </div>
        <div className="canvas-legend" aria-hidden="true">
          <span className="legend-printable">{strings.canvas.printable}</span>
          <span className="legend-imposition">{strings.canvas.imposition}</span>
        </div>
      </div>
    </section>
  );
}

export type StudioProjectStore = ReturnType<typeof createProjectStore>;
export type StudioWorkspaceStore = ReturnType<typeof createWorkspaceStore>;
export type StudioProject = ProjectDocument;
