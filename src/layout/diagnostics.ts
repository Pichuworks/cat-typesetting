import type { FixedSizeLayoutInput } from './types';

export const maximumScaleDiagnostic = (
  input: FixedSizeLayoutInput,
  scale: number,
  requiredWidthMm: number,
  requiredHeightMm: number,
) => ({
  severity: 'error' as const,
  code: 'MAX_SCALE_SUGGESTION',
  message: `请求尺寸无法放入可用区域。需要 ${requiredWidthMm.toFixed(2)} × ${requiredHeightMm.toFixed(2)} mm，可用 ${input.boundsMm.width.toFixed(2)} × ${input.boundsMm.height.toFixed(2)} mm；最大统一缩放率为 ${(scale * 100).toFixed(2)}%。`,
  data: {
    scale,
    requiredWidthMm,
    requiredHeightMm,
    requestedWidthMm: input.trimWidthMm,
    requestedHeightMm: input.trimHeightMm,
    suggestedWidthMm: input.trimWidthMm * scale,
    suggestedHeightMm: input.trimHeightMm * scale,
    availableWidthMm: input.boundsMm.width,
    availableHeightMm: input.boundsMm.height,
  },
});
