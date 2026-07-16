import type { RenderPlan } from '@/rendering';
import { getRequiredImagingCapabilityStatus } from './capabilities';
import { renderProfessionalFile } from './professional-render-client';
import type {
  ProfessionalRenderProgress,
  ProfessionalRenderResult,
  RenderBinaryResource,
} from './professional-render.types';

export type ExportEncoderId = RenderPlan['output']['format'];

/** Complete browser-local export request consumed by every format adapter. */
export interface ExportJob {
  plan: RenderPlan;
  assets?: RenderBinaryResource[];
  profiles?: RenderBinaryResource[];
  signal?: AbortSignal;
  onProgress?: (progress: ProfessionalRenderProgress) => void;
}

/** Format-independent sizing and memory facts available before resource loading. */
export interface ExportEstimate {
  widthPx: number;
  heightPx: number;
  estimatedRawBytes: number;
  estimatedPeakBytes: number;
  memoryRisk: RenderPlan['memory']['risk'];
}

/** Public extensibility boundary for current and future browser encoders. */
export interface ExportEncoder {
  id: ExportEncoderId;
  label: string;
  isSupported(): boolean;
  estimate(spec: ExportJob): ExportEstimate;
  encode(spec: ExportJob): Promise<Blob>;
}

/** Application adapter retaining independent verification and temporary-storage ownership. */
export interface VerifiedExportEncoder extends ExportEncoder {
  encodeVerified(spec: ExportJob): Promise<ProfessionalRenderResult>;
}

const assertMatchingFormat = (id: ExportEncoderId, plan: RenderPlan) => {
  if (plan.output.format !== id || plan.output.encoder.format !== id) {
    throw new Error(`编码器 ${id} 无法处理 ${plan.output.format} RenderPlan`);
  }
};

const createEncoder = (id: ExportEncoderId, label: string): VerifiedExportEncoder => {
  const encodeVerified = async (spec: ExportJob) => {
    assertMatchingFormat(id, spec.plan);
    if (!spec.plan.processingFit) {
      const failures = spec.plan.diagnostics
        .filter((diagnostic) => diagnostic.severity === 'error')
        .map((diagnostic) => diagnostic.message)
        .join('；');
      throw new Error(`RenderPlan 未通过加工可行性检查${failures ? `：${failures}` : ''}`);
    }
    const capability = getRequiredImagingCapabilityStatus();
    if (!capability.supported) {
      throw new Error(`${label} 编码器不可用：缺少 ${capability.missing.join(', ')}`);
    }
    return renderProfessionalFile(
      {
        plan: spec.plan,
        assets: spec.assets ?? [],
        profiles: spec.profiles ?? [],
      },
      {
        ...(spec.signal !== undefined && { signal: spec.signal }),
        ...(spec.onProgress !== undefined && { onProgress: spec.onProgress }),
      },
    );
  };
  return {
    id,
    label,
    isSupported: () => getRequiredImagingCapabilityStatus().supported,
    estimate(spec) {
      assertMatchingFormat(id, spec.plan);
      return {
        widthPx: spec.plan.output.widthPx,
        heightPx: spec.plan.output.heightPx,
        estimatedRawBytes: spec.plan.output.widthPx * spec.plan.output.heightPx * 4,
        estimatedPeakBytes: spec.plan.memory.estimatedPeakBytes,
        memoryRisk: spec.plan.memory.risk,
      };
    },
    encodeVerified,
    async encode(spec) {
      const result = await encodeVerified(spec);
      if (result.dispose !== undefined) {
        setTimeout(() => void result.dispose?.(), 5 * 60 * 1000);
      }
      return result.blob;
    },
  };
};

export const exportEncoders = [
  createEncoder('jpeg', 'JPEG'),
  createEncoder('png', 'PNG'),
  createEncoder('pdf', 'PDF'),
  createEncoder('tiff', 'TIFF'),
] as const satisfies readonly VerifiedExportEncoder[];

export const getExportEncoder = (id: ExportEncoderId): VerifiedExportEncoder => {
  const encoder = exportEncoders.find((candidate) => candidate.id === id);
  if (encoder === undefined) throw new Error(`未知导出编码器：${id}`);
  return encoder;
};
