import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { FixedProductCreationSpec } from '@/app/commands/project-commands';
import { createFixedProjectProducts } from '@/app/commands/project-commands';
import type { LayoutResult } from '@/domain/layout';
import { makeProject } from '../tests/builders';
import { LayoutPanel } from './LayoutPanel';

const a5Spec: FixedProductCreationSpec = {
  trimWidthMm: 148,
  trimHeightMm: 210,
  quantity: 2,
  bleedMm: 0,
  safeMm: 5,
  gapMm: 0,
  allowRotation: true,
  allowScaleDown: false,
  assetShortagePolicy: 'blank',
};
const a5WorkflowSpec = { ...a5Spec, aspectRatio: 148 / 210 };

test('shows exact A5 failure diagnostics and never applies a scaled layout', async () => {
  const user = userEvent.setup();
  const project = createFixedProjectProducts(makeProject(), a5Spec, () => crypto.randomUUID());
  project.cropMarks.reserveSpace = 'none';
  const apply = vi.fn<(result: LayoutResult, spec: FixedProductCreationSpec) => void>();
  render(
    <LayoutPanel
      mode="fixed-size-fixed-quantity"
      project={project}
      spec={a5WorkflowSpec}
      onApply={apply}
      onCreateOptimized={vi.fn()}
    />,
  );
  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  expect(screen.getByText(/最大统一缩放率为 97.14%/)).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
  expect(project.items.every((item) => item.trimBoxMm.width === 148)).toBe(true);
});

test('discloses requested size, scale, and actual Trim size when scaling is explicitly allowed', async () => {
  const user = userEvent.setup();
  const spec = { ...a5WorkflowSpec, allowScaleDown: true };
  const project = createFixedProjectProducts(makeProject(), spec, () => crypto.randomUUID());
  project.cropMarks.reserveSpace = 'none';
  const apply = vi.fn<(result: LayoutResult, spec: FixedProductCreationSpec) => void>();
  render(
    <LayoutPanel
      mode="fixed-size-fixed-quantity"
      project={project}
      spec={spec}
      onApply={apply}
      onCreateOptimized={vi.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  expect(apply).toHaveBeenCalledOnce();
  expect(screen.getByText('请求成品尺寸').nextSibling?.textContent).toBe('148.00 × 210.00 mm');
  expect(screen.getByText('实际缩放率').nextSibling?.textContent).toBe('97.14%');
  expect(screen.getByText('实际成品尺寸').nextSibling?.textContent).toBe('143.77 × 204.00 mm');
});

test('applies the mixed three-postcard arrangement with project item IDs', async () => {
  const user = userEvent.setup();
  const spec = {
    ...a5WorkflowSpec,
    trimWidthMm: 100,
    trimHeightMm: 148,
    quantity: 3,
    gapMm: 3,
    aspectRatio: 100 / 148,
  };
  const project = createFixedProjectProducts(makeProject(), spec, () => crypto.randomUUID());
  project.cropMarks.reserveSpace = 'none';
  const apply = vi.fn<(result: LayoutResult, spec: FixedProductCreationSpec) => void>();
  render(
    <LayoutPanel
      mode="fixed-size-fixed-quantity"
      project={project}
      spec={spec}
      onApply={apply}
      onCreateOptimized={vi.fn()}
    />,
  );
  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  expect(apply).toHaveBeenCalledOnce();
  const applied = apply.mock.calls[0]?.[0];
  if (applied === undefined) throw new Error('Expected an applied layout result');
  expect(applied.placements.map((placement) => placement.itemId)).toEqual(
    project.items.map((item) => item.id),
  );
  expect(apply.mock.calls[0]?.[1]).toEqual(spec);
});

test('uses project imposition insets as the automatic layout bounds', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.impositionInsetsMm = { top: 5, right: 5, bottom: 5, left: 5 };
  project.cropMarks.reserveSpace = 'none';
  const apply = vi.fn<(result: LayoutResult, spec: FixedProductCreationSpec) => void>();
  render(
    <LayoutPanel
      mode="fixed-size-fixed-quantity"
      project={project}
      spec={{
        ...a5WorkflowSpec,
        trimWidthMm: 100,
        trimHeightMm: 148,
        quantity: 1,
        aspectRatio: 100 / 148,
      }}
      onApply={apply}
      onCreateOptimized={vi.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  const result = apply.mock.calls[0]?.[0];
  if (result === undefined) throw new Error('Expected an applied layout result');
  expect(result.availableBoundsMm).toEqual({ x: 8, y: 8, width: 194, height: 281 });
});

test('calculates and applies the maximum fixed-size quantity', async () => {
  const user = userEvent.setup();
  const createOptimized = vi.fn();
  const spec = {
    ...a5WorkflowSpec,
    trimWidthMm: 100,
    trimHeightMm: 148,
    gapMm: 3,
    aspectRatio: 100 / 148,
  };
  const project = makeProject();
  project.cropMarks.reserveSpace = 'none';
  render(
    <LayoutPanel
      mode="fixed-size-maximum-quantity"
      project={project}
      spec={spec}
      onApply={vi.fn()}
      onCreateOptimized={createOptimized}
    />,
  );
  await user.click(screen.getByRole('button', { name: '计算并应用' }));
  expect(createOptimized).toHaveBeenCalledOnce();
  const [createdSpec, result, mode] = createOptimized.mock.calls[0] as [
    FixedProductCreationSpec,
    LayoutResult,
    string,
  ];
  expect(createdSpec.quantity).toBe(3);
  expect(result.placements).toHaveLength(3);
  expect(mode).toBe('fixed-size-maximum-quantity');
  expect(screen.getByText('当前条件最多可放置 3 个成品。')).toBeTruthy();
});

test('calculates and applies the largest Trim size for a fixed quantity', async () => {
  const user = userEvent.setup();
  const createOptimized = vi.fn();
  const project = makeProject();
  project.cropMarks.reserveSpace = 'none';
  render(
    <LayoutPanel
      mode="fixed-quantity-maximum-size"
      project={project}
      spec={a5WorkflowSpec}
      onApply={vi.fn()}
      onCreateOptimized={createOptimized}
    />,
  );
  await user.click(screen.getByRole('button', { name: '计算并应用' }));
  expect(createOptimized).toHaveBeenCalledOnce();
  const [createdSpec, result, mode] = createOptimized.mock.calls[0] as [
    FixedProductCreationSpec,
    LayoutResult,
    string,
  ];
  expect(createdSpec.trimWidthMm).toBeCloseTo((148 / 210) * 204, 6);
  expect(createdSpec.trimHeightMm).toBeCloseTo(204, 6);
  expect(result.scaleApplied).toBe(1);
  expect(mode).toBe('fixed-quantity-maximum-size');
});

test('uses the automatic crop-mark reserve when maximizing quantity', async () => {
  const user = userEvent.setup();
  const createOptimized = vi.fn();
  const spec = {
    ...a5WorkflowSpec,
    trimWidthMm: 100,
    trimHeightMm: 148,
    gapMm: 3,
    aspectRatio: 100 / 148,
  };
  render(
    <LayoutPanel
      mode="fixed-size-maximum-quantity"
      project={makeProject()}
      spec={spec}
      onApply={vi.fn()}
      onCreateOptimized={createOptimized}
    />,
  );
  await user.click(screen.getByRole('button', { name: '计算并应用' }));
  const [, result] = createOptimized.mock.calls[0] as [FixedProductCreationSpec, LayoutResult];
  expect(result.placements).toHaveLength(2);
  expect(result.availableBoundsMm.width).toBeCloseTo(187.9, 8);
  expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_SPACE_RESERVED',
  );
});
