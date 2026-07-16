import { useRef, useState } from 'react';
import type {
  KeyboardEvent as ReactKeyboardEvent,
  DragEvent as ReactDragEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { strings } from '@/app/i18n';
import type { GuideSpec, NormalizedCrop, ProductItem, ProjectDocument } from '@/domain/project';
import { getPaperBoxMm } from '@/geometry/boxes';
import { createViewportTransform } from './viewport-transform';
import { GeometryLayers, type LayerVisibility } from './GeometryLayers';
import { usePointerTransaction } from './usePointerTransaction';
import { resizeRectFromCorner, type ResizeHandle } from './resize-geometry';
import { appendSelection, itemIdsInMarquee, marqueeRectFromPoints } from './marquee-selection';
import { hasAssetDragData, readAssetDragData } from './asset-drag';
import {
  createProjectSnapCandidates,
  snapPointToCandidates,
  snapRectTranslation,
  type SnapCandidateSet,
  type SnapGuide,
} from './snapping';
import {
  fitCropSourcePreviewMm,
  resizeNormalizedCropFromCorner,
  translateNormalizedCrop,
  type CropResizeHandle,
} from './crop-geometry';

export interface EditorCanvasProps {
  project: ProjectDocument;
  previewUrls?: Readonly<Record<string, string>>;
  zoom: number;
  snapEnabled: boolean;
  nudgeStepMm: number;
  imageEditItemId: string | undefined;
  layers: LayerVisibility;
  selectedItemIds: readonly string[];
  selectedGuideId: string | undefined;
  onSelect: (itemIds: readonly string[]) => void;
  onGuideSelect: (guideId: string | undefined) => void;
  onBeginMove: () => void;
  onMove: (itemIds: readonly string[], dxMm: number, dyMm: number) => void;
  onCommitMove: () => void;
  onCancelMove: () => void;
  onBeginResize: () => void;
  onResize: (itemId: string, rect: ProductItem['trimBoxMm']) => void;
  onCommitResize: () => void;
  onCancelResize: () => void;
  onBeginGuideMove: () => void;
  onMoveGuide: (guideId: string, positionMm: number) => void;
  onCommitGuideMove: () => void;
  onCancelGuideMove: () => void;
  onDeleteGuide: (guideId: string) => void;
  onImageEditItemChange: (itemId: string | undefined) => void;
  onBeginImageMove: () => void;
  onMoveImage: (itemId: string, dxMm: number, dyMm: number) => void;
  onCommitImageMove: () => void;
  onCancelImageMove: () => void;
  onBeginImageCrop: () => void;
  onChangeImageCrop: (itemId: string, crop: NormalizedCrop) => void;
  onCommitImageCrop: () => void;
  onCancelImageCrop: () => void;
  onAssignAsset?: (itemId: string, assetId: string) => void;
  onDelete: (itemIds: readonly string[]) => void;
  onDuplicate: (itemIds: readonly string[]) => readonly string[];
  onUndo: () => void;
  onRedo: () => void;
}

const editableTarget = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

export function EditorCanvas(props: EditorCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [marqueeRectMm, setMarqueeRectMm] = useState<ProductItem['trimBoxMm']>();
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [assetDropItemId, setAssetDropItemId] = useState<string>();
  const dragIds = useRef<string[]>([]);
  const imageDragItemId = useRef<string | undefined>(undefined);
  const doubleClickItemId = useRef<string | undefined>(undefined);
  const snapSuppressed = useRef(false);
  const guideMoveState = useRef<
    | {
        guideId: string;
        axis: GuideSpec['axis'];
        startPositionMm: number;
      }
    | undefined
  >(undefined);
  const dragSnapState = useRef<
    | (SnapCandidateSet & {
        sourceRectsMm: ProductItem['trimBoxMm'][];
        appliedTranslationMm: { x: number; y: number };
        cssPxPerMm: number;
      })
    | undefined
  >(undefined);
  const marqueeState = useRef<
    | {
        pointerId: number;
        startMm: { x: number; y: number };
        baseSelection: readonly string[];
        additive: boolean;
      }
    | undefined
  >(undefined);
  const resizeState = useRef<
    | {
        itemId: string;
        handle: ResizeHandle;
        startRectMm: ProductItem['trimBoxMm'];
        pointerMm: { x: number; y: number };
        aspectRatioLocked: boolean;
        candidates: SnapCandidateSet;
        cssPxPerMm: number;
      }
    | undefined
  >(undefined);
  const cropEditState = useRef<
    | {
        mode: 'resize';
        itemId: string;
        handle: CropResizeHandle;
        startCrop: NormalizedCrop;
        pointerMm: { x: number; y: number };
        sourcePreviewMm: ProductItem['trimBoxMm'];
        aspectRatioLocked: boolean;
      }
    | {
        mode: 'move';
        itemId: string;
        startCrop: NormalizedCrop;
        sourcePreviewMm: ProductItem['trimBoxMm'];
      }
    | undefined
  >(undefined);
  const paper = getPaperBoxMm(props.project.printProfile);
  const handleAssetDragEnter = (event: ReactDragEvent<SVGGElement>, item: ProductItem) => {
    if (!hasAssetDragData(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setAssetDropItemId(item.id);
  };
  const handleAssetDragLeave = (event: ReactDragEvent<SVGGElement>, item: ProductItem) => {
    if (assetDropItemId !== item.id) return;
    const related = event.relatedTarget;
    if (related instanceof Node && event.currentTarget.contains(related)) return;
    setAssetDropItemId(undefined);
  };
  const handleAssetDrop = (event: ReactDragEvent<SVGGElement>, item: ProductItem) => {
    if (!hasAssetDragData(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    setAssetDropItemId(undefined);
    const assetId = readAssetDragData(event.dataTransfer);
    if (assetId !== undefined) props.onAssignAsset?.(item.id, assetId);
  };
  const transaction = usePointerTransaction({
    begin: props.onBeginMove,
    update: (_delta, totalDelta) => {
      const state = dragSnapState.current;
      if (state === undefined) return;
      const result =
        props.snapEnabled && !snapSuppressed.current
          ? snapRectTranslation({
              rectsMm: state.sourceRectsMm,
              translationMm: totalDelta,
              xCandidatesMm: state.xCandidatesMm,
              yCandidatesMm: state.yCandidatesMm,
              toleranceCssPx: 6,
              cssPxPerMm: state.cssPxPerMm,
            })
          : { translationMm: totalDelta, guides: [] };
      const dxMm = result.translationMm.x - state.appliedTranslationMm.x;
      const dyMm = result.translationMm.y - state.appliedTranslationMm.y;
      if (dxMm !== 0 || dyMm !== 0) props.onMove(dragIds.current, dxMm, dyMm);
      state.appliedTranslationMm = result.translationMm;
      setSnapGuides(result.guides);
    },
    commit: () => {
      dragSnapState.current = undefined;
      setSnapGuides([]);
      props.onCommitMove();
    },
    cancel: () => {
      dragSnapState.current = undefined;
      setSnapGuides([]);
      props.onCancelMove();
    },
  });
  const resizeTransaction = usePointerTransaction({
    begin: props.onBeginResize,
    update: (delta) => {
      const state = resizeState.current;
      if (state === undefined) return;
      state.pointerMm = {
        x: state.pointerMm.x + delta.x,
        y: state.pointerMm.y + delta.y,
      };
      const snapped =
        props.snapEnabled && !snapSuppressed.current
          ? snapPointToCandidates({
              pointMm: state.pointerMm,
              ...state.candidates,
              toleranceCssPx: 6,
              cssPxPerMm: state.cssPxPerMm,
            })
          : { pointMm: state.pointerMm };
      const rect = resizeRectFromCorner({
        startRectMm: state.startRectMm,
        handle: state.handle,
        pointerMm: snapped.pointMm,
        aspectRatioLocked: state.aspectRatioLocked,
      });
      props.onResize(state.itemId, rect);
      const edgeX = state.handle.endsWith('west') ? rect.x : rect.x + rect.width;
      const edgeY = state.handle.startsWith('north') ? rect.y : rect.y + rect.height;
      setSnapGuides([
        ...(snapped.snappedX !== undefined && Math.abs(edgeX - snapped.snappedX) < 1e-7
          ? [{ axis: 'x' as const, positionMm: snapped.snappedX }]
          : []),
        ...(snapped.snappedY !== undefined && Math.abs(edgeY - snapped.snappedY) < 1e-7
          ? [{ axis: 'y' as const, positionMm: snapped.snappedY }]
          : []),
      ]);
    },
    commit: () => {
      setSnapGuides([]);
      props.onCommitResize();
    },
    cancel: () => {
      setSnapGuides([]);
      props.onCancelResize();
    },
  });
  const imageTransaction = usePointerTransaction({
    begin: props.onBeginImageMove,
    update: ({ x, y }) => {
      const itemId = imageDragItemId.current;
      if (itemId !== undefined) props.onMoveImage(itemId, x, y);
    },
    commit: () => {
      imageDragItemId.current = undefined;
      props.onCommitImageMove();
    },
    cancel: () => {
      imageDragItemId.current = undefined;
      props.onCancelImageMove();
    },
  });
  const cropEditTransaction = usePointerTransaction({
    begin: props.onBeginImageCrop,
    update: (delta, totalDelta) => {
      const state = cropEditState.current;
      if (state === undefined) return;
      if (state.mode === 'move') {
        props.onChangeImageCrop(
          state.itemId,
          translateNormalizedCrop(state.startCrop, totalDelta, state.sourcePreviewMm),
        );
        return;
      }
      state.pointerMm = {
        x: state.pointerMm.x + delta.x,
        y: state.pointerMm.y + delta.y,
      };
      props.onChangeImageCrop(
        state.itemId,
        resizeNormalizedCropFromCorner({
          startCrop: state.startCrop,
          handle: state.handle,
          pointerMm: state.pointerMm,
          sourcePreviewMm: state.sourcePreviewMm,
          aspectRatioLocked: state.aspectRatioLocked,
        }),
      );
    },
    commit: () => {
      cropEditState.current = undefined;
      props.onCommitImageCrop();
    },
    cancel: () => {
      cropEditState.current = undefined;
      props.onCancelImageCrop();
    },
  });
  const guideTransaction = usePointerTransaction({
    begin: props.onBeginGuideMove,
    update: (_delta, totalDelta) => {
      const state = guideMoveState.current;
      if (state === undefined) return;
      const deltaMm = state.axis === 'vertical' ? totalDelta.x : totalDelta.y;
      const maximumMm = state.axis === 'vertical' ? paper.width : paper.height;
      props.onMoveGuide(
        state.guideId,
        Math.min(maximumMm, Math.max(0, state.startPositionMm + deltaMm)),
      );
    },
    commit: () => {
      guideMoveState.current = undefined;
      props.onCommitGuideMove();
    },
    cancel: () => {
      guideMoveState.current = undefined;
      props.onCancelGuideMove();
    },
  });

  const screenToPaper = (event: ReactPointerEvent) => {
    const svg = svgRef.current;
    if (svg === null) return { x: 0, y: 0 };
    const bounds = svg.getBoundingClientRect();
    return createViewportTransform({
      originCssPx: { x: bounds.left, y: bounds.top },
      cssPxPerMm: bounds.width / paper.width,
      panCssPx: { x: 0, y: 0 },
    }).screenToPaper({ x: event.clientX, y: event.clientY });
  };

  const cssPxPerMm = () => {
    const width = svgRef.current?.getBoundingClientRect().width;
    return width === undefined || width <= 0 ? 1 : width / paper.width;
  };

  const clampToPaper = (point: { x: number; y: number }) => ({
    x: Math.min(paper.width, Math.max(0, point.x)),
    y: Math.min(paper.height, Math.max(0, point.y)),
  });

  const startMarquee = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (
      event.button !== 0 ||
      transaction.active() ||
      resizeTransaction.active() ||
      imageTransaction.active() ||
      cropEditTransaction.active() ||
      guideTransaction.active()
    )
      return;
    doubleClickItemId.current = undefined;
    if (props.imageEditItemId !== undefined) props.onImageEditItemChange(undefined);
    props.onGuideSelect(undefined);
    const startMm = clampToPaper(screenToPaper(event));
    const baseSelection = event.shiftKey ? [...props.selectedItemIds] : [];
    marqueeState.current = {
      pointerId: event.pointerId,
      startMm,
      baseSelection,
      additive: event.shiftKey,
    };
    setMarqueeRectMm(marqueeRectFromPoints(startMm, startMm));
    props.onSelect(baseSelection);
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const updateMarquee = (event: ReactPointerEvent<SVGSVGElement>) => {
    const state = marqueeState.current;
    if (state === undefined || state.pointerId !== event.pointerId) return;
    const rect = marqueeRectFromPoints(state.startMm, clampToPaper(screenToPaper(event)));
    setMarqueeRectMm(rect);
    const matches = itemIdsInMarquee(props.project.items, rect);
    props.onSelect(state.additive ? appendSelection(state.baseSelection, matches) : matches);
  };

  const finishMarquee = (pointerId: number) => {
    if (marqueeState.current?.pointerId !== pointerId) return;
    marqueeState.current = undefined;
    setMarqueeRectMm(undefined);
  };

  const cancelMarquee = () => {
    const state = marqueeState.current;
    if (state === undefined) return;
    props.onSelect(state.baseSelection);
    marqueeState.current = undefined;
    setMarqueeRectMm(undefined);
  };

  const startItemDrag = (event: ReactPointerEvent<SVGGElement>, item: ProductItem) => {
    event.stopPropagation();
    doubleClickItemId.current = item.id;
    if (
      transaction.active() ||
      resizeTransaction.active() ||
      imageTransaction.active() ||
      cropEditTransaction.active() ||
      guideTransaction.active()
    )
      return;
    props.onGuideSelect(undefined);
    if (event.detail >= 2 && item.placement !== undefined) {
      props.onSelect([item.id]);
      props.onImageEditItemChange(item.id);
      svgRef.current?.focus();
      return;
    }
    if (props.imageEditItemId === item.id && item.placement !== undefined) {
      props.onSelect([item.id]);
      imageDragItemId.current = item.id;
      imageTransaction.start(event.pointerId, screenToPaper(event));
      svgRef.current?.focus();
      svgRef.current?.setPointerCapture?.(event.pointerId);
      return;
    }
    if (props.imageEditItemId !== undefined) props.onImageEditItemChange(undefined);
    const current = props.selectedItemIds;
    const selected = event.shiftKey
      ? current.includes(item.id)
        ? current.filter((id) => id !== item.id)
        : [...current, item.id]
      : current.includes(item.id)
        ? [...current]
        : [item.id];
    if (selected.length === 0) {
      props.onSelect([]);
      return;
    }
    props.onSelect(selected);
    if (item.locked) return;
    const movable = props.project.items.filter(
      (candidate) => selected.includes(candidate.id) && !candidate.locked,
    );
    dragIds.current = movable.map((candidate) => candidate.id);
    const candidates = createProjectSnapCandidates(props.project, dragIds.current);
    dragSnapState.current = {
      sourceRectsMm: movable.map((candidate) => ({ ...candidate.trimBoxMm })),
      appliedTranslationMm: { x: 0, y: 0 },
      cssPxPerMm: cssPxPerMm(),
      ...candidates,
    };
    setSnapGuides([]);
    transaction.start(event.pointerId, screenToPaper(event));
    svgRef.current?.focus();
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const startImageEdit = (event: ReactMouseEvent<SVGGElement>, item: ProductItem) => {
    event.stopPropagation();
    if (item.placement === undefined) return;
    props.onSelect([item.id]);
    props.onImageEditItemChange(item.id);
    svgRef.current?.focus();
  };

  const startCapturedImageEdit = (event: ReactMouseEvent<SVGSVGElement>) => {
    const itemId = doubleClickItemId.current;
    if (itemId === undefined) return;
    const item = props.project.items.find((candidate) => candidate.id === itemId);
    if (item?.placement === undefined) return;
    event.stopPropagation();
    props.onSelect([item.id]);
    props.onImageEditItemChange(item.id);
    svgRef.current?.focus();
  };

  const startResize = (
    event: ReactPointerEvent<SVGGElement>,
    item: ProductItem,
    handle: ResizeHandle,
  ) => {
    event.stopPropagation();
    if (
      item.locked ||
      transaction.active() ||
      resizeTransaction.active() ||
      imageTransaction.active() ||
      cropEditTransaction.active() ||
      guideTransaction.active() ||
      props.imageEditItemId !== undefined
    )
      return;
    props.onSelect([item.id]);
    const pointerMm = screenToPaper(event);
    resizeState.current = {
      itemId: item.id,
      handle,
      startRectMm: { ...item.trimBoxMm },
      pointerMm,
      aspectRatioLocked: item.aspectRatioLocked,
      candidates: createProjectSnapCandidates(props.project, [item.id]),
      cssPxPerMm: cssPxPerMm(),
    };
    setSnapGuides([]);
    resizeTransaction.start(event.pointerId, pointerMm);
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const startGuideDrag = (event: ReactPointerEvent<SVGGElement>, guide: GuideSpec) => {
    event.stopPropagation();
    if (
      transaction.active() ||
      resizeTransaction.active() ||
      imageTransaction.active() ||
      cropEditTransaction.active() ||
      guideTransaction.active()
    )
      return;
    props.onSelect([]);
    props.onImageEditItemChange(undefined);
    props.onGuideSelect(guide.id);
    svgRef.current?.focus();
    if (guide.locked) return;
    guideMoveState.current = {
      guideId: guide.id,
      axis: guide.axis,
      startPositionMm: guide.positionMm,
    };
    const pointMm = screenToPaper(event);
    guideTransaction.start(event.pointerId, pointMm);
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const startCropResize = (
    event: ReactPointerEvent<SVGGElement>,
    item: ProductItem,
    handle: CropResizeHandle,
  ) => {
    event.stopPropagation();
    if (
      item.placement === undefined ||
      props.imageEditItemId !== item.id ||
      transaction.active() ||
      resizeTransaction.active() ||
      imageTransaction.active() ||
      cropEditTransaction.active() ||
      guideTransaction.active()
    )
      return;
    const asset = props.project.assets.find(
      (candidate) => candidate.id === item.placement?.assetId,
    );
    if (asset === undefined) return;
    const pointerMm = screenToPaper(event);
    cropEditState.current = {
      mode: 'resize',
      itemId: item.id,
      handle,
      startCrop: { ...item.placement.crop },
      pointerMm,
      sourcePreviewMm: fitCropSourcePreviewMm(item.trimBoxMm, asset.widthPx, asset.heightPx),
      aspectRatioLocked: item.placement.cropAspectRatioLocked ?? false,
    };
    cropEditTransaction.start(event.pointerId, pointerMm);
    svgRef.current?.focus();
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const startCropMove = (event: ReactPointerEvent<SVGRectElement>, item: ProductItem) => {
    event.stopPropagation();
    if (
      item.placement === undefined ||
      props.imageEditItemId !== item.id ||
      transaction.active() ||
      resizeTransaction.active() ||
      imageTransaction.active() ||
      cropEditTransaction.active() ||
      guideTransaction.active()
    )
      return;
    const asset = props.project.assets.find(
      (candidate) => candidate.id === item.placement?.assetId,
    );
    if (asset === undefined) return;
    const pointerMm = screenToPaper(event);
    cropEditState.current = {
      mode: 'move',
      itemId: item.id,
      startCrop: { ...item.placement.crop },
      sourcePreviewMm: fitCropSourcePreviewMm(item.trimBoxMm, asset.widthPx, asset.heightPx),
    };
    cropEditTransaction.start(event.pointerId, pointerMm);
    svgRef.current?.focus();
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    if (editableTarget(event.target)) return;
    const command = event.ctrlKey || event.metaKey;
    if (command && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) props.onRedo();
      else props.onUndo();
      return;
    }
    if (command && event.key.toLowerCase() === 'd' && props.selectedItemIds.length > 0) {
      event.preventDefault();
      const duplicated = props.onDuplicate(props.selectedItemIds);
      if (duplicated.length > 0) {
        props.onImageEditItemChange(undefined);
        props.onSelect(duplicated);
      }
      return;
    }
    if (event.key === 'Escape') {
      transaction.cancel();
      resizeTransaction.cancel();
      imageTransaction.cancel();
      cropEditTransaction.cancel();
      guideTransaction.cancel();
      cancelMarquee();
      resizeState.current = undefined;
      props.onImageEditItemChange(undefined);
      props.onGuideSelect(undefined);
      return;
    }
    const selectedGuide = props.project.guidesMm.find(
      (guide) => guide.id === props.selectedGuideId,
    );
    if ((event.key === 'Delete' || event.key === 'Backspace') && selectedGuide !== undefined) {
      event.preventDefault();
      if (!selectedGuide.locked) {
        props.onDeleteGuide(selectedGuide.id);
        props.onGuideSelect(undefined);
      }
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && props.selectedItemIds.length > 0) {
      event.preventDefault();
      props.onDelete(props.selectedItemIds);
      props.onImageEditItemChange(undefined);
      props.onSelect([]);
      return;
    }
    const step = event.shiftKey ? props.nudgeStepMm * 10 : props.nudgeStepMm;
    const deltas: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const delta = deltas[event.key];
    if (delta !== undefined && selectedGuide !== undefined) {
      const guideDelta = selectedGuide.axis === 'vertical' ? delta.x : delta.y;
      if (guideDelta !== 0) {
        event.preventDefault();
        if (!selectedGuide.locked) {
          const maximumMm = selectedGuide.axis === 'vertical' ? paper.width : paper.height;
          props.onMoveGuide(
            selectedGuide.id,
            Math.min(maximumMm, Math.max(0, selectedGuide.positionMm + guideDelta)),
          );
        }
      }
      return;
    }
    if (delta !== undefined && props.selectedItemIds.length > 0) {
      event.preventDefault();
      if (props.imageEditItemId !== undefined) {
        props.onMoveImage(props.imageEditItemId, delta.x, delta.y);
      } else {
        props.onMove(props.selectedItemIds, delta.x, delta.y);
      }
    }
  };

  return (
    <svg
      ref={svgRef}
      className="paper-sheet editor-canvas"
      viewBox={`0 0 ${paper.width} ${paper.height}`}
      role="application"
      aria-label={strings.canvas.title}
      tabIndex={0}
      onPointerMove={(event) => {
        snapSuppressed.current = event.altKey;
        const point = screenToPaper(event);
        transaction.move(event.pointerId, point);
        resizeTransaction.move(event.pointerId, point);
        imageTransaction.move(event.pointerId, point);
        cropEditTransaction.move(event.pointerId, point);
        guideTransaction.move(event.pointerId, point);
        updateMarquee(event);
      }}
      onPointerUp={(event) => {
        snapSuppressed.current = false;
        transaction.commit(event.pointerId);
        resizeTransaction.commit(event.pointerId);
        imageTransaction.commit(event.pointerId);
        cropEditTransaction.commit(event.pointerId);
        guideTransaction.commit(event.pointerId);
        finishMarquee(event.pointerId);
        resizeState.current = undefined;
      }}
      onPointerCancel={() => {
        snapSuppressed.current = false;
        transaction.cancel();
        resizeTransaction.cancel();
        imageTransaction.cancel();
        cropEditTransaction.cancel();
        guideTransaction.cancel();
        cancelMarquee();
        resizeState.current = undefined;
      }}
      onPointerDown={startMarquee}
      onDoubleClick={startCapturedImageEdit}
      onKeyDown={handleKeyDown}
      style={{ '--canvas-zoom': props.zoom } as React.CSSProperties}
    >
      <GeometryLayers
        project={props.project}
        {...(props.previewUrls !== undefined && { previewUrls: props.previewUrls })}
        layers={props.layers}
        selectedItemIds={props.selectedItemIds}
        imageEditItemId={props.imageEditItemId}
        assetDropItemId={assetDropItemId}
        onItemPointerDown={startItemDrag}
        onItemDoubleClick={startImageEdit}
        onItemAssetDragEnter={handleAssetDragEnter}
        onItemAssetDragOver={handleAssetDragEnter}
        onItemAssetDragLeave={handleAssetDragLeave}
        onItemAssetDrop={handleAssetDrop}
        onResizeHandlePointerDown={startResize}
        onCropHandlePointerDown={startCropResize}
        onCropWindowPointerDown={startCropMove}
      />
      {props.layers.guides && (
        <g className="project-guides" data-testid="project-guides">
          {props.project.guidesMm.map((guide) => {
            const selected = guide.id === props.selectedGuideId;
            const label =
              guide.axis === 'vertical'
                ? strings.canvas.verticalGuideLabel(guide.positionMm.toFixed(2))
                : strings.canvas.horizontalGuideLabel(guide.positionMm.toFixed(2));
            const line =
              guide.axis === 'vertical'
                ? { x1: guide.positionMm, y1: 0, x2: guide.positionMm, y2: paper.height }
                : { x1: 0, y1: guide.positionMm, x2: paper.width, y2: guide.positionMm };
            return (
              <g
                key={guide.id}
                className="project-guide"
                data-guide-id={guide.id}
                data-axis={guide.axis}
                data-selected={selected}
                data-locked={guide.locked}
                role="button"
                aria-label={label}
                onPointerDown={(event) => startGuideDrag(event, guide)}
              >
                <line className="project-guide-line" {...line} />
                <line className="project-guide-hit" {...line} />
              </g>
            );
          })}
        </g>
      )}
      {snapGuides.length > 0 && (
        <g className="snap-guides" data-testid="snap-guides" aria-hidden="true">
          {snapGuides.map((guide) =>
            guide.axis === 'x' ? (
              <line
                key={`x-${guide.positionMm}`}
                className="snap-guide"
                data-axis="x"
                x1={guide.positionMm}
                y1={0}
                x2={guide.positionMm}
                y2={paper.height}
              />
            ) : (
              <line
                key={`y-${guide.positionMm}`}
                className="snap-guide"
                data-axis="y"
                x1={0}
                y1={guide.positionMm}
                x2={paper.width}
                y2={guide.positionMm}
              />
            ),
          )}
        </g>
      )}
      {marqueeRectMm !== undefined && (
        <rect
          className="marquee-selection"
          data-testid="marquee-selection"
          x={marqueeRectMm.x}
          y={marqueeRectMm.y}
          width={marqueeRectMm.width}
          height={marqueeRectMm.height}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </svg>
  );
}
