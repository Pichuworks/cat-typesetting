import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { MixedProductCreationSpec } from '@/app/commands/project-commands';
import type { LayoutResult } from '@/domain/layout';
import { makeProject } from '../tests/builders';
import { MixedLayoutPanel } from './MixedLayoutPanel';

const spec: MixedProductCreationSpec = {
  groups: [
    {
      id: 'postcards',
      name: '明信片',
      trimWidthMm: 100,
      trimHeightMm: 148,
      quantity: 2,
      allowRotation: true,
    },
    {
      id: 'cards',
      name: '小卡',
      trimWidthMm: 50,
      trimHeightMm: 70,
      quantity: 4,
      allowRotation: true,
    },
  ],
  optimization: 'cut-efficiency',
  bleedMm: 0,
  safeMm: 5,
  gapMm: 0,
  assetShortagePolicy: 'cycle',
};

test('calculates a mixed Guillotine layout and displays its cut order', async () => {
  const user = userEvent.setup();
  const create = vi.fn<(next: MixedProductCreationSpec, result: LayoutResult) => void>();
  const project = makeProject();
  project.cropMarks.reserveSpace = 'none';
  render(<MixedLayoutPanel project={project} spec={spec} onChange={vi.fn()} onCreate={create} />);

  await user.click(screen.getByRole('button', { name: '计算并应用' }));
  expect(create).toHaveBeenCalledOnce();
  expect(create.mock.calls[0]?.[1].placements).toHaveLength(6);
  expect(screen.getByRole('heading', { name: '裁切顺序' })).toBeTruthy();
  expect(screen.getByText('结果数量').nextSibling?.textContent).toBe('6');
});

test('uses the automatic crop-mark reserve for mixed-size solving', async () => {
  const user = userEvent.setup();
  const create = vi.fn<(next: MixedProductCreationSpec, result: LayoutResult) => void>();
  const smallSpec: MixedProductCreationSpec = {
    ...spec,
    groups: [
      {
        id: 'small-cards',
        name: '小卡',
        trimWidthMm: 50,
        trimHeightMm: 70,
        quantity: 2,
        allowRotation: true,
      },
    ],
  };
  render(
    <MixedLayoutPanel
      project={makeProject()}
      spec={smallSpec}
      onChange={vi.fn()}
      onCreate={create}
    />,
  );
  await user.click(screen.getByRole('button', { name: '计算并应用' }));
  const result = create.mock.calls[0]?.[1];
  expect(result?.availableBoundsMm.width).toBeCloseTo(187.9, 8);
  expect(result?.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
    'CROP_MARK_SPACE_RESERVED',
  );
});

test('shows a two-cut channel sequence for a nonzero trim gap', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.cropMarks.reserveSpace = 'none';
  render(
    <MixedLayoutPanel
      project={project}
      spec={{
        ...spec,
        groups: [
          {
            id: 'photos',
            name: '照片',
            trimWidthMm: 89,
            trimHeightMm: 127,
            quantity: 2,
            allowRotation: true,
          },
        ],
        gapMm: 3,
      }}
      onChange={vi.fn()}
      onCreate={vi.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: '计算并应用' }));
  expect(screen.getByRole('heading', { name: '裁切顺序' })).toBeTruthy();
  expect(screen.getAllByText(/移除 3\.0 mm 裁切通道/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/不能生成共刀/)).toBeNull();
});

test('updates mixed groups and optimization controls through explicit specs', async () => {
  const user = userEvent.setup();
  const change = vi.fn<(next: MixedProductCreationSpec) => void>();
  render(
    <MixedLayoutPanel project={makeProject()} spec={spec} onChange={change} onCreate={vi.fn()} />,
  );

  await user.selectOptions(screen.getByRole('combobox', { name: '优化目标' }), 'sheet-utilization');
  expect(change.mock.calls.at(-1)?.[0].optimization).toBe('sheet-utilization');
  await user.click(screen.getByRole('button', { name: '删除组别 2' }));
  expect(change.mock.calls.at(-1)?.[0].groups).toHaveLength(1);
});

test('applies an explicit cutting channel to mixed-size solving', async () => {
  const user = userEvent.setup();
  const create = vi.fn<(next: MixedProductCreationSpec, result: LayoutResult) => void>();
  const project = makeProject();
  project.cropMarks.reserveSpace = 'none';
  function Harness() {
    const [current, setCurrent] = useState<MixedProductCreationSpec>({
      ...spec,
      groups: [
        {
          id: 'small-cards',
          name: '小卡',
          trimWidthMm: 50,
          trimHeightMm: 70,
          quantity: 2,
          allowRotation: true,
        },
      ],
      bleedMm: 2,
      gapMm: 1,
    });
    return (
      <MixedLayoutPanel project={project} spec={current} onChange={setCurrent} onCreate={create} />
    );
  }
  render(<Harness />);
  await user.selectOptions(
    screen.getByRole('combobox', { name: '间距与裁切策略' }),
    'independent-channel',
  );
  const channel = screen.getByRole('spinbutton', { name: '裁切通道宽度' });
  await user.clear(channel);
  await user.type(channel, '3');
  expect(screen.getByText(/Trim 间距从 1\.00 mm 提升为 7\.00 mm/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: '计算并应用' }));
  expect(create.mock.calls[0]?.[0]).toMatchObject({
    spacingStrategy: 'independent-channel',
    cuttingChannelMm: 3,
  });
});
