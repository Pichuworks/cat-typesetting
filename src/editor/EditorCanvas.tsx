import { useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { ProductItem, ProjectDocument } from '@/domain/project';
import { getPaperBoxMm } from '@/geometry/boxes';
import { createViewportTransform } from './viewport-transform';
import { GeometryLayers, type LayerVisibility } from './GeometryLayers';
import { usePointerTransaction } from './usePointerTransaction';
import { resizeRectFromCorner, type ResizeHandle } from './resize-geometry';
import { appendSelection, itemIdsInMarquee, marqueeRectFromPoints } from './marquee-selection';

export interface EditorCanvasProps {
  project: ProjectDocument;
  previewUrls?: Readonly<Record<string, string>>;
  zoom: number;
  layers: LayerVisibility;
  selectedItemIds: readonly string[];
  onSelect: (itemIds: readonly string[]) => void;
  onBeginMove: () => void;
  onMove: (itemIds: readonly string[], dxMm: number, dyMm: number) => void;
  onCommitMove: () => void;
  onCancelMove: () => void;
  onBeginResize: () => void;
  onResize: (itemId: string, rect: ProductItem['trimBoxMm']) => void;
  onCommitResize: () => void;
  onCancelResize: () => void;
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
  const dragIds = useRef<string[]>([]);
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
      }
    | undefined
  >(undefined);
  const paper = getPaperBoxMm(props.project.printProfile);
  const transaction = usePointerTransaction({
    begin: props.onBeginMove,
    update: ({ x, y }) => props.onMove(dragIds.current, x, y),
    commit: props.onCommitMove,
    cancel: props.onCancelMove,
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
      props.onResize(
        state.itemId,
        resizeRectFromCorner({
          startRectMm: state.startRectMm,
          handle: state.handle,
          pointerMm: state.pointerMm,
          aspectRatioLocked: state.aspectRatioLocked,
        }),
      );
    },
    commit: props.onCommitResize,
    cancel: props.onCancelResize,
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

  const clampToPaper = (point: { x: number; y: number }) => ({
    x: Math.min(paper.width, Math.max(0, point.x)),
    y: Math.min(paper.height, Math.max(0, point.y)),
  });

  const startMarquee = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button !== 0 || transaction.active() || resizeTransaction.active()) return;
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
    if (item.locked || transaction.active() || resizeTransaction.active()) return;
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
    dragIds.current = selected;
    transaction.start(event.pointerId, screenToPaper(event));
    svgRef.current?.setPointerCapture?.(event.pointerId);
  };

  const startResize = (
    event: ReactPointerEvent<SVGGElement>,
    item: ProductItem,
    handle: ResizeHandle,
  ) => {
    event.stopPropagation();
    if (item.locked || transaction.active() || resizeTransaction.active()) return;
    props.onSelect([item.id]);
    const pointerMm = screenToPaper(event);
    resizeState.current = {
      itemId: item.id,
      handle,
      startRectMm: { ...item.trimBoxMm },
      pointerMm,
      aspectRatioLocked: item.aspectRatioLocked,
    };
    resizeTransaction.start(event.pointerId, pointerMm);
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
      if (duplicated.length > 0) props.onSelect(duplicated);
      return;
    }
    if (event.key === 'Escape') {
      transaction.cancel();
      resizeTransaction.cancel();
      cancelMarquee();
      resizeState.current = undefined;
      return;
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && props.selectedItemIds.length > 0) {
      event.preventDefault();
      props.onDelete(props.selectedItemIds);
      props.onSelect([]);
      return;
    }
    const step = event.shiftKey ? 1 : 0.1;
    const deltas: Record<string, { x: number; y: number }> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: -step },
      ArrowDown: { x: 0, y: step },
    };
    const delta = deltas[event.key];
    if (delta !== undefined && props.selectedItemIds.length > 0) {
      event.preventDefault();
      props.onMove(props.selectedItemIds, delta.x, delta.y);
    }
  };

  return (
    <svg
      ref={svgRef}
      className="paper-sheet editor-canvas"
      viewBox={`0 0 ${paper.width} ${paper.height}`}
      role="application"
      aria-label="拼版画布"
      tabIndex={0}
      onPointerMove={(event) => {
        const point = screenToPaper(event);
        transaction.move(event.pointerId, point);
        resizeTransaction.move(event.pointerId, point);
        updateMarquee(event);
      }}
      onPointerUp={(event) => {
        transaction.commit(event.pointerId);
        resizeTransaction.commit(event.pointerId);
        finishMarquee(event.pointerId);
        resizeState.current = undefined;
      }}
      onPointerCancel={() => {
        transaction.cancel();
        resizeTransaction.cancel();
        cancelMarquee();
        resizeState.current = undefined;
      }}
      onPointerDown={startMarquee}
      onKeyDown={handleKeyDown}
      style={{ '--canvas-zoom': props.zoom } as React.CSSProperties}
    >
      <GeometryLayers
        project={props.project}
        {...(props.previewUrls !== undefined && { previewUrls: props.previewUrls })}
        layers={props.layers}
        selectedItemIds={props.selectedItemIds}
        onItemPointerDown={startItemDrag}
        onResizeHandlePointerDown={startResize}
      />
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
