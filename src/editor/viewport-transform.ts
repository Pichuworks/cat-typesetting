export interface Point2d {
  x: number;
  y: number;
}

export interface ViewportTransformOptions {
  originCssPx: Point2d;
  cssPxPerMm: number;
  panCssPx: Point2d;
}

export interface ViewportTransform {
  paperToScreen(pointMm: Point2d): Point2d;
  screenToPaper(pointCssPx: Point2d): Point2d;
  screenDeltaToPaper(deltaCssPx: Point2d): Point2d;
}

const requirePoint = (point: Point2d, label: string) => {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new RangeError(`${label} coordinates must be finite`);
  }
};

/** Create a reversible editor-only transform around the millimetre paper model. */
export function createViewportTransform(options: ViewportTransformOptions): ViewportTransform {
  requirePoint(options.originCssPx, 'Viewport origin');
  requirePoint(options.panCssPx, 'Viewport pan');
  if (!Number.isFinite(options.cssPxPerMm) || options.cssPxPerMm <= 0) {
    throw new RangeError('CSS pixels per millimetre must be finite and positive');
  }
  const { originCssPx, panCssPx, cssPxPerMm } = options;
  return {
    paperToScreen(pointMm) {
      requirePoint(pointMm, 'Paper point');
      return {
        x: originCssPx.x + panCssPx.x + pointMm.x * cssPxPerMm,
        y: originCssPx.y + panCssPx.y + pointMm.y * cssPxPerMm,
      };
    },
    screenToPaper(pointCssPx) {
      requirePoint(pointCssPx, 'Screen point');
      return {
        x: (pointCssPx.x - originCssPx.x - panCssPx.x) / cssPxPerMm,
        y: (pointCssPx.y - originCssPx.y - panCssPx.y) / cssPxPerMm,
      };
    },
    screenDeltaToPaper(deltaCssPx) {
      requirePoint(deltaCssPx, 'Screen delta');
      return { x: deltaCssPx.x / cssPxPerMm, y: deltaCssPx.y / cssPxPerMm };
    },
  };
}
