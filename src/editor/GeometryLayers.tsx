import type { PointerEvent as ReactPointerEvent } from 'react';
import { generateSharedCropMarks } from '@/crop-marks';
import type { ProductItem, ProjectDocument } from '@/domain/project';
import {
  getImpositionBoxMm,
  getItemBoxesMm,
  getPaperBoxMm,
  getPrintableBoxMm,
  getQualityBoxMm,
} from '@/geometry/boxes';

export interface LayerVisibility {
  trim: boolean;
  bleed: boolean;
  safe: boolean;
  marks: boolean;
}

export interface GeometryLayersProps {
  project: ProjectDocument;
  previewUrls?: Readonly<Record<string, string>>;
  layers: LayerVisibility;
  selectedItemIds: readonly string[];
  onItemPointerDown?: (event: ReactPointerEvent<SVGGElement>, item: ProductItem) => void;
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
  onItemPointerDown,
}: GeometryLayersProps) {
  const paper = getPaperBoxMm(project.printProfile);
  const printable = getPrintableBoxMm(project.printProfile);
  const quality = getQualityBoxMm(project.printProfile);
  const imposition = getImpositionBoxMm(project);
  const selected = new Set(selectedItemIds);
  const cropMarks = generateSharedCropMarks(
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
      {quality !== undefined && (
        <g data-layer="quality">
          <RectShape className="quality-box" rect={quality} />
        </g>
      )}
      <g data-layer="printable">
        <RectShape className="printable-box" rect={printable} />
      </g>
      <g data-layer="imposition">
        <RectShape className="imposition-box" rect={imposition} />
      </g>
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
          return (
            <g
              key={item.id}
              className="product-item"
              data-testid={`product-${item.id}`}
              data-selected={selected.has(item.id)}
              data-locked={item.locked}
              onPointerDown={(event) => onItemPointerDown?.(event, item)}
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
