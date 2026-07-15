import { useRef } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { ProductItem, ProjectDocument } from '@/domain/project';
import { getPaperBoxMm } from '@/geometry/boxes';
import { createViewportTransform } from './viewport-transform';
import { GeometryLayers, type LayerVisibility } from './GeometryLayers';
import { usePointerTransaction } from './usePointerTransaction';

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
  onDelete: (itemIds: readonly string[]) => void;
  onUndo: () => void;
  onRedo: () => void;
}

const editableTarget = (target: EventTarget | null) =>
  target instanceof HTMLInputElement ||
  target instanceof HTMLTextAreaElement ||
  target instanceof HTMLSelectElement;

export function EditorCanvas(props: EditorCanvasProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragIds = useRef<string[]>([]);
  const paper = getPaperBoxMm(props.project.printProfile);
  const transaction = usePointerTransaction({
    begin: props.onBeginMove,
    update: ({ x, y }) => props.onMove(dragIds.current, x, y),
    commit: props.onCommitMove,
    cancel: props.onCancelMove,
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

  const startItemDrag = (event: ReactPointerEvent<SVGGElement>, item: ProductItem) => {
    event.stopPropagation();
    if (item.locked || transaction.active()) return;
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

  const handleKeyDown = (event: ReactKeyboardEvent<SVGSVGElement>) => {
    if (editableTarget(event.target)) return;
    const command = event.ctrlKey || event.metaKey;
    if (command && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) props.onRedo();
      else props.onUndo();
      return;
    }
    if (event.key === 'Escape') {
      transaction.cancel();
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
      onPointerMove={(event) => transaction.move(event.pointerId, screenToPaper(event))}
      onPointerUp={(event) => transaction.commit(event.pointerId)}
      onPointerCancel={() => transaction.cancel()}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) props.onSelect([]);
      }}
      onKeyDown={handleKeyDown}
      style={{ '--canvas-zoom': props.zoom } as React.CSSProperties}
    >
      <GeometryLayers
        project={props.project}
        {...(props.previewUrls !== undefined && { previewUrls: props.previewUrls })}
        layers={props.layers}
        selectedItemIds={props.selectedItemIds}
        onItemPointerDown={startItemDrag}
      />
    </svg>
  );
}
