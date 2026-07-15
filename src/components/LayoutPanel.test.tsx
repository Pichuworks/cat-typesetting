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

test('shows exact A5 failure diagnostics and never applies a scaled layout', async () => {
  const user = userEvent.setup();
  const project = createFixedProjectProducts(makeProject(), a5Spec, () => crypto.randomUUID());
  const apply = vi.fn<(result: LayoutResult) => void>();
  render(<LayoutPanel project={project} spec={a5Spec} onApply={apply} />);
  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  expect(screen.getByText(/最大统一缩放率为 97.14%/)).toBeTruthy();
  expect(apply).not.toHaveBeenCalled();
  expect(project.items.every((item) => item.trimBoxMm.width === 148)).toBe(true);
});

test('applies the mixed three-postcard arrangement with project item IDs', async () => {
  const user = userEvent.setup();
  const spec = { ...a5Spec, trimWidthMm: 100, trimHeightMm: 148, quantity: 3, gapMm: 3 };
  const project = createFixedProjectProducts(makeProject(), spec, () => crypto.randomUUID());
  const apply = vi.fn<(result: LayoutResult) => void>();
  render(<LayoutPanel project={project} spec={spec} onApply={apply} />);
  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  expect(apply).toHaveBeenCalledOnce();
  const applied = apply.mock.calls[0]?.[0];
  if (applied === undefined) throw new Error('Expected an applied layout result');
  expect(applied.placements.map((placement) => placement.itemId)).toEqual(
    project.items.map((item) => item.id),
  );
});
