import { createRulerTicks } from './ruler';

export function CanvasRulers({
  widthMm,
  heightMm,
  cssPxPerMm,
}: {
  widthMm: number;
  heightMm: number;
  cssPxPerMm: number;
}) {
  const horizontal = createRulerTicks(widthMm, cssPxPerMm);
  const vertical = createRulerTicks(heightMm, cssPxPerMm);
  return (
    <>
      <div className="ruler ruler--horizontal" aria-hidden="true">
        {horizontal.map((tick) => (
          <span
            className="ruler-tick"
            data-major={tick.major}
            data-mm={tick.positionMm}
            key={tick.positionMm}
            style={{ left: `${tick.positionMm * cssPxPerMm}px` }}
          >
            {tick.label !== undefined && <small>{tick.label}</small>}
          </span>
        ))}
      </div>
      <div className="ruler ruler--vertical" aria-hidden="true">
        {vertical.map((tick) => (
          <span
            className="ruler-tick"
            data-major={tick.major}
            data-mm={tick.positionMm}
            key={tick.positionMm}
            style={{ top: `${tick.positionMm * cssPxPerMm}px` }}
          >
            {tick.label !== undefined && <small>{tick.label}</small>}
          </span>
        ))}
      </div>
    </>
  );
}
