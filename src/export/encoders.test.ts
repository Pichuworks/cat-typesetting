import { afterEach, expect, test, vi } from 'vitest';
import { replaceExportFormat } from '@/app/commands/project-commands';
import { buildRenderPlan } from '@/rendering';
import { makeProject } from '../tests/builders';
import { exportEncoders, getExportEncoder } from './encoders';

const mocks = vi.hoisted(() => ({
  renderProfessionalFile: vi.fn(),
  capabilityStatus: vi.fn(() => ({ supported: true, missing: [] })),
}));

vi.mock('./capabilities', () => ({
  getRequiredImagingCapabilityStatus: mocks.capabilityStatus,
}));

vi.mock('./professional-render-client', () => ({
  renderProfessionalFile: mocks.renderProfessionalFile,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  mocks.renderProfessionalFile.mockReset();
  mocks.capabilityStatus.mockClear();
});

test('registers one stable encoder for every validated export format', () => {
  expect(exportEncoders.map(({ id, label }) => ({ id, label }))).toEqual([
    { id: 'jpeg', label: 'JPEG' },
    { id: 'png', label: 'PNG' },
    { id: 'pdf', label: 'PDF' },
    { id: 'tiff', label: 'TIFF' },
  ]);
  expect(new Set(exportEncoders).size).toBe(4);
});

test.each(['jpeg', 'png', 'pdf', 'tiff'] as const)(
  '%s encoder estimates the immutable RenderPlan without loading resources',
  (format) => {
    const plan = buildRenderPlan(replaceExportFormat(makeProject(), format));
    const estimate = getExportEncoder(format).estimate({ plan });
    expect(estimate).toEqual({
      widthPx: plan.output.widthPx,
      heightPx: plan.output.heightPx,
      estimatedRawBytes: plan.output.widthPx * plan.output.heightPx * 4,
      estimatedPeakBytes: plan.memory.estimatedPeakBytes,
      memoryRisk: plan.memory.risk,
    });
  },
);

test('rejects a RenderPlan routed to the wrong format adapter', () => {
  const plan = buildRenderPlan(makeProject());
  expect(() => getExportEncoder('tiff').estimate({ plan })).toThrow(
    '编码器 tiff 无法处理 jpeg RenderPlan',
  );
});

test('public encode returns a Blob through the verified professional render path', async () => {
  vi.stubGlobal('Worker', class WorkerStub {});
  const plan = buildRenderPlan(makeProject());
  const encoded = new Blob(['verified'], { type: 'image/jpeg' });
  mocks.renderProfessionalFile.mockResolvedValue({
    kind: 'file',
    blob: encoded,
    byteLength: encoded.size,
    storage: 'memory',
    mimeType: 'image/jpeg',
    extension: 'jpg',
    verification: {
      widthPx: plan.output.widthPx,
      heightPx: plan.output.heightPx,
      ppiX: plan.output.ppi,
      ppiY: plan.output.ppi,
      bitsPerSample: [8, 8, 8],
      colorModel: 'rgb',
      iccBytes: 0,
    },
  });
  const signal = new AbortController().signal;
  const onProgress = vi.fn();

  await expect(getExportEncoder('jpeg').encode({ plan, signal, onProgress })).resolves.toBe(
    encoded,
  );
  expect(mocks.renderProfessionalFile).toHaveBeenCalledWith(
    { plan, assets: [], profiles: [] },
    { signal, onProgress },
  );
});
