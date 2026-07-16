/** Width and height measured in editor CSS pixels. */
export interface FitPageSizePx {
  width: number;
  height: number;
}

/** Reserved viewport space around a fitted Paper Box. */
export interface FitPageInsetsPx {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Inputs for resolving a workspace-only fit-page zoom. */
export interface FitPageZoomOptions {
  viewportPx: FitPageSizePx;
  paperMm: FitPageSizePx;
  insetsPx?: FitPageInsetsPx;
  cssPxPerMm?: number;
  minimumZoom?: number;
  maximumZoom?: number;
}

/** Stable editor preview scale; never used for export conversion. */
export const EDITOR_CSS_PX_PER_MM = 2;

/** Paper-stage margins; the attached rulers fit inside the top/left allowance. */
export const DEFAULT_FIT_PAGE_INSETS_PX: FitPageInsetsPx = {
  top: 42,
  right: 32,
  bottom: 54,
  left: 32,
};

const requirePositiveSize = (size: FitPageSizePx, label: string) => {
  if (
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.height) ||
    size.width <= 0 ||
    size.height <= 0
  ) {
    throw new RangeError(`${label} dimensions must be finite and positive`);
  }
};

const requireInsets = (insets: FitPageInsetsPx) => {
  if (Object.values(insets).some((value) => !Number.isFinite(value) || value < 0)) {
    throw new RangeError('Fit-page insets must be finite and non-negative');
  }
};

/** Resolve an editor-only zoom that keeps the complete Paper Box in view. */
export function calculateFitPageZoom({
  viewportPx,
  paperMm,
  insetsPx = DEFAULT_FIT_PAGE_INSETS_PX,
  cssPxPerMm = EDITOR_CSS_PX_PER_MM,
  minimumZoom = 0.25,
  maximumZoom = 4,
}: FitPageZoomOptions): number {
  requirePositiveSize(viewportPx, 'Viewport');
  requirePositiveSize(paperMm, 'Paper');
  requireInsets(insetsPx);
  if (!Number.isFinite(cssPxPerMm) || cssPxPerMm <= 0) {
    throw new RangeError('Editor CSS pixels per millimetre must be finite and positive');
  }
  if (
    !Number.isFinite(minimumZoom) ||
    !Number.isFinite(maximumZoom) ||
    minimumZoom <= 0 ||
    maximumZoom < minimumZoom
  ) {
    throw new RangeError('Fit-page zoom limits are invalid');
  }

  const availableWidthPx = viewportPx.width - insetsPx.left - insetsPx.right;
  const availableHeightPx = viewportPx.height - insetsPx.top - insetsPx.bottom;
  if (availableWidthPx <= 0 || availableHeightPx <= 0) return minimumZoom;

  const widthZoom = availableWidthPx / (paperMm.width * cssPxPerMm);
  const heightZoom = availableHeightPx / (paperMm.height * cssPxPerMm);
  return Math.min(maximumZoom, Math.max(minimumZoom, Math.min(widthZoom, heightZoom)));
}
