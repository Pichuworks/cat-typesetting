import type {
  DragEvent as ReactDragEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import { generateCropMarks } from '@/crop-marks';
import type { ProductItem, ProjectDocument } from '@/domain/project';
import {
  getImpositionBoxMm,
  getItemBoxesMm,
  getPaperBoxMm,
  getPrintableBoxMm,
  getQualityBoxMm,
} from '@/geometry/boxes';
import type { ResizeHandle } from './resize-geometry';

export interface LayerVisibility {
  printable: boolean;
  quality: boolean;
  imposition: boolean;
  trim: boolean;
  bleed: boolean;
  safe: boolean;
  marks: boolean;
  guides: boolean;
}

export interface GeometryLayersProps {
  project: ProjectDocument;
  previewUrls?: Readonly<Record<string, string>>;
  layers: LayerVisibility;
  selectedItemIds: readonly string[];
  imageEditItemId: string | undefined;
  assetDropItemId?: string | undefined;
  onItemPointerDown?: (event: ReactPointerEvent<SVGGElement>, item: ProductItem) => void;
  onItemDoubleClick?: (event: ReactMouseEvent<SVGGElement>, item: ProductItem) => void;
  onItemAssetDragEnter?: (event: ReactDragEvent<SVGGElement>, item: ProductItem) => void;
  onItemAssetDragOver?: (event: ReactDragEvent<SVGGElement>, item: ProductItem) => void;
  onItemAssetDragLeave?: (event: ReactDragEvent<SVGGElement>, item: ProductItem) => void;
  onItemAssetDrop?: (event: ReactDragEvent<SVGGElement>, item: ProductItem) => void;
  onResizeHandlePointerDown?: (
    event: ReactPointerEvent<SVGGElement>,
    item: ProductItem,
    handle: ResizeHandle,
  ) => void;
}

const RectShape = ({
  className,
  rect,
}: {
  className: string;
  rect: { x: number; y: number; width: number; height: number };
}) => (
  <rect
    className={className}
    x={rect.x}
    y={rect.y}
    width={rect.width}
    height={rect.height}
    vectorEffect="non-scaling-stroke"
  />
);

/** Render semantic editor geometry directly from the validated millimetre model. */
export function GeometryLayers({
  project,
  previewUrls = {},
  layers,
  selectedItemIds,
  imageEditItemId,
  assetDropItemId,
  onItemPointerDown,
  onItemDoubleClick,
  onItemAssetDragEnter,
  onItemAssetDragOver,
  onItemAssetDragLeave,
  onItemAssetDrop,
  onResizeHandlePointerDown,
}: GeometryLayersProps) {
  const paper = getPaperBoxMm(project.printProfile);
  const printable = getPrintableBoxMm(project.printProfile);
  const quality = getQualityBoxMm(project.printProfile);
  const imposition = getImpositionBoxMm(project);
  const selected = new Set(selectedItemIds);
  const cropMarks = generateCropMarks(
    project.items.map((item) => ({
      id: item.id,
      trimBoxMm: item.trimBoxMm,
      bleedInsetsMm: item.bleedInsetsMm,
    })),
    printable,
    project.cropMarks,
  );

  return (
    <>
      <g data-layer="paper">
        <RectShape className="paper-box" rect={paper} />
      </g>
      {layers.quality && quality !== undefined && (
        <g data-layer="quality">
          <RectShape className="quality-box" rect={quality} />
        </g>
      )}
      {layers.printable && (
        <g data-layer="printable">
          <RectShape className="printable-box" rect={printable} />
        </g>
      )}
      {layers.imposition && (
        <g data-layer="imposition">
          <RectShape className="imposition-box" rect={imposition} />
        </g>
      )}
      <g data-layer="items">
        {project.items.map((item) => {
          const boxes = getItemBoxesMm(item);
          const placement = item.placement;
          const previewUrl = placement === undefined ? undefined : previewUrls[placement.assetId];
          const horizontal = placement?.alignment.horizontal ?? 'center';
          const vertical = placement?.alignment.vertical ?? 'center';
          const align = `${horizontal === 'start' ? 'xMin' : horizontal === 'end' ? 'xMax' : 'xMid'}${vertical === 'start' ? 'YMin' : vertical === 'end' ? 'YMax' : 'YMid'}`;
          const fit = placement?.fitMode === 'cover' ? 'slice' : 'meet';
          const preserveAspectRatio = placement?.fitMode === 'stretch' ? 'none' : `${align} ${fit}`;
          const renderFrame = placement?.bleedMode === 'fill' ? boxes.bleed : boxes.trim;
          const clipId = `image-clip-${item.id}`;
          const editingImage = imageEditItemId === item.id && placement !== undefined;
          return (
            <g
              key={item.id}
              className="product-item"
              data-testid={`product-${item.id}`}
              data-selected={selected.has(item.id)}
              data-locked={item.locked}
              data-image-editing={editingImage}
              data-asset-drop-target={assetDropItemId === item.id}
              onPointerDown={(event) => onItemPointerDown?.(event, item)}
              onDoubleClick={(event) => onItemDoubleClick?.(event, item)}
              onDragEnter={(event) => onItemAssetDragEnter?.(event, item)}
              onDragOver={(event) => onItemAssetDragOver?.(event, item)}
              onDragLeave={(event) => onItemAssetDragLeave?.(event, item)}
              onDrop={(event) => onItemAssetDrop?.(event, item)}
            >
              <RectShape className="item-placeholder" rect={boxes.trim} />
              {previewUrl !== undefined && placement !== undefined && (
                <>
                  <defs>
                    <clipPath id={clipId}>
                      <rect
                        x={renderFrame.x}
                        y={renderFrame.y}
                        width={renderFrame.width}
                        height={renderFrame.height}
                      />
                    </clipPath>
                  </defs>
                  <image
                    className="item-preview"
                    href={previewUrl}
                    x={renderFrame.x + placement.offsetX}
                    y={renderFrame.y + placement.offsetY}
                    width={renderFrame.width * placement.zoom}
                    height={renderFrame.height * placement.zoom}
                    opacity={placement.opacity}
                    preserveAspectRatio={preserveAspectRatio}
                    clipPath={`url(#${clipId})`}
                    transform={
                      placement.rotationDeg === 0
                        ? undefined
                        : `rotate(${placement.rotationDeg} ${renderFrame.x + renderFrame.width / 2} ${renderFrame.y + renderFrame.height / 2})`
                    }
                  />
                </>
              )}
              {layers.bleed && <RectShape className="bleed-box" rect={boxes.bleed} />}
              {layers.safe && <RectShape className="safe-box" rect={boxes.safe} />}
              {layers.trim && <RectShape className="trim-box" rect={boxes.trim} />}
              <rect
                className="item-hit-target"
                x={boxes.trim.x}
                y={boxes.trim.y}
                width={boxes.trim.width}
                height={boxes.trim.height}
              />
              {selected.has(item.id) && <RectShape className="selection-box" rect={boxes.trim} />}
              {editingImage && (
                <g className="image-edit-overlay" data-testid={`image-edit-overlay-${item.id}`}>
                  <RectShape className="image-edit-box" rect={boxes.trim} />
                  <circle
                    className="image-edit-anchor"
                    cx={boxes.trim.x + boxes.trim.width / 2}
                    cy={boxes.trim.y + boxes.trim.height / 2}
                    r={2}
                    vectorEffect="non-scaling-stroke"
                  />
                </g>
              )}
              {selectedItemIds.length === 1 &&
                selected.has(item.id) &&
                !item.locked &&
                !editingImage && (
                  <ResizeHandles
                    item={item}
                    onPointerDown={(event, handle) =>
                      onResizeHandlePointerDown?.(event, item, handle)
                    }
                  />
                )}
            </g>
          );
        })}
      </g>
      {layers.marks && (
        <g data-layer="crop-marks" data-testid="crop-marks">
          {cropMarks.segments.map((segment) => (
            <line
              key={segment.id}
              className="crop-mark"
              x1={segment.startMm.x}
              y1={segment.startMm.y}
              x2={segment.endMm.x}
              y2={segment.endMm.y}
              strokeWidth={segment.strokeMm}
              strokeLinecap="butt"
            />
          ))}
        </g>
      )}
    </>
  );
}

const HANDLE_TARGET_MM = 6;
const HANDLE_VISUAL_MM = 3;

function ResizeHandles({
  item,
  onPointerDown,
}: {
  item: ProductItem;
  onPointerDown: (event: ReactPointerEvent<SVGGElement>, handle: ResizeHandle) => void;
}) {
  const rect = item.trimBoxMm;
  const corners: Array<{ handle: ResizeHandle; x: number; y: number }> = [
    { handle: 'north-west', x: rect.x, y: rect.y },
    { handle: 'north-east', x: rect.x + rect.width, y: rect.y },
    { handle: 'south-east', x: rect.x + rect.width, y: rect.y + rect.height },
    { handle: 'south-west', x: rect.x, y: rect.y + rect.height },
  ];
  return (
    <g className="selection-handles" data-testid={`resize-handles-${item.id}`}>
      {corners.map(({ handle, x, y }) => (
        <g
          key={handle}
          className="resize-handle-target"
          data-handle={handle}
          data-testid={`resize-handle-${handle}-${item.id}`}
          onPointerDown={(event) => onPointerDown(event, handle)}
        >
          <rect
            className="resize-handle-hit"
            x={x - HANDLE_TARGET_MM / 2}
            y={y - HANDLE_TARGET_MM / 2}
            width={HANDLE_TARGET_MM}
            height={HANDLE_TARGET_MM}
          />
          <rect
            className="resize-handle-visual"
            x={x - HANDLE_VISUAL_MM / 2}
            y={y - HANDLE_VISUAL_MM / 2}
            width={HANDLE_VISUAL_MM}
            height={HANDLE_VISUAL_MM}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
    </g>
  );
}
