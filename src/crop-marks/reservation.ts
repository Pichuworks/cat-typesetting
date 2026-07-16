import type { InsetsMm, RectMm } from '@/domain/common';
import type { CropMarkSpec, LayoutDiagnostic, LayoutResult } from '@/domain/layout';

const EPSILON_MM = 1e-9;
const zeroInsets = (): InsetsMm => ({ top: 0, right: 0, bottom: 0, left: 0 });

export interface CropMarkLayoutReservation {
  boundsMm: RectMm;
  requiredInsetsMm: InsetsMm;
  additionalInsetsMm: InsetsMm;
  diagnostics: LayoutDiagnostic[];
}

const insetAxis = (origin: number, length: number, leading: number, trailing: number) => {
  if (leading + trailing > length + EPSILON_MM) {
    return { origin: origin + length / 2, length: 0 };
  }
  return { origin: origin + leading, length: Math.max(0, length - leading - trailing) };
};

const intersectAxis = (
  firstOrigin: number,
  firstLength: number,
  secondOrigin: number,
  secondLength: number,
) => {
  const start = Math.max(firstOrigin, secondOrigin);
  const end = Math.min(firstOrigin + firstLength, secondOrigin + secondLength);
  if (end >= start) return { origin: start, length: end - start };
  return {
    origin: Math.min(firstOrigin + firstLength, Math.max(firstOrigin, secondOrigin)),
    length: 0,
  };
};

/**
 * Resolve the automatic-layout box after one exterior crop-mark footprint.
 * Existing Imposition insets satisfy the requirement before any extra inset is applied.
 */
export function resolveCropMarkLayoutBounds(
  printableBoxMm: RectMm,
  impositionBoxMm: RectMm,
  bleedInsetsMm: InsetsMm,
  spec: CropMarkSpec,
): CropMarkLayoutReservation {
  if (!spec.enabled || spec.reserveSpace !== 'automatic') {
    return {
      boundsMm: { ...impositionBoxMm },
      requiredInsetsMm: zeroInsets(),
      additionalInsetsMm: zeroInsets(),
      diagnostics: [],
    };
  }

  const markFootprintMm = spec.offsetMm + spec.clearanceMm + spec.lengthMm + spec.strokeMm / 2;
  const requiredInsetsMm: InsetsMm = {
    top: bleedInsetsMm.top + markFootprintMm,
    right: bleedInsetsMm.right + markFootprintMm,
    bottom: bleedInsetsMm.bottom + markFootprintMm,
    left: bleedInsetsMm.left + markFootprintMm,
  };
  const reservedX = insetAxis(
    printableBoxMm.x,
    printableBoxMm.width,
    requiredInsetsMm.left,
    requiredInsetsMm.right,
  );
  const reservedY = insetAxis(
    printableBoxMm.y,
    printableBoxMm.height,
    requiredInsetsMm.top,
    requiredInsetsMm.bottom,
  );
  const intersectionX = intersectAxis(
    impositionBoxMm.x,
    impositionBoxMm.width,
    reservedX.origin,
    reservedX.length,
  );
  const intersectionY = intersectAxis(
    impositionBoxMm.y,
    impositionBoxMm.height,
    reservedY.origin,
    reservedY.length,
  );
  const boundsMm: RectMm = {
    x: intersectionX.origin,
    y: intersectionY.origin,
    width: intersectionX.length,
    height: intersectionY.length,
  };
  const additionalInsetsMm: InsetsMm = {
    top: Math.max(0, boundsMm.y - impositionBoxMm.y),
    right: Math.max(0, impositionBoxMm.x + impositionBoxMm.width - (boundsMm.x + boundsMm.width)),
    bottom: Math.max(
      0,
      impositionBoxMm.y + impositionBoxMm.height - (boundsMm.y + boundsMm.height),
    ),
    left: Math.max(0, boundsMm.x - impositionBoxMm.x),
  };
  const impossible =
    requiredInsetsMm.left + requiredInsetsMm.right > printableBoxMm.width + EPSILON_MM ||
    requiredInsetsMm.top + requiredInsetsMm.bottom > printableBoxMm.height + EPSILON_MM;
  const diagnostics: LayoutDiagnostic[] = impossible
    ? [
        {
          severity: 'error',
          code: 'CROP_MARK_RESERVATION_EXCEEDS_PRINTABLE_BOX',
          message: '当前出血和裁切标记参数会占满 Printable Box，自动拼版没有可用区域。',
          data: { requiredInsetsMm, printableBoxMm },
        },
      ]
    : Object.values(additionalInsetsMm).some((value) => value > EPSILON_MM)
      ? [
          {
            severity: 'info',
            code: 'CROP_MARK_SPACE_RESERVED',
            message: `已为外围裁切标记自动预留空间；布局可用区域为 ${boundsMm.width.toFixed(2)} × ${boundsMm.height.toFixed(2)} mm。`,
            data: { requiredInsetsMm, additionalInsetsMm, availableBoundsMm: boundsMm },
          },
        ]
      : [];
  return { boundsMm, requiredInsetsMm, additionalInsetsMm, diagnostics };
}

export const applyCropMarkLayoutReservation = (
  layout: LayoutResult,
  reservation: CropMarkLayoutReservation,
): LayoutResult => ({
  ...layout,
  diagnostics: [...reservation.diagnostics, ...layout.diagnostics],
});
