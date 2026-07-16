import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { FixedProductCreationSpec } from '@/app/commands/project-commands';
import { ProductCreator, type ImpositionWorkflowSpec } from './ProductCreator';

const startingSpec: ImpositionWorkflowSpec = {
  trimWidthMm: 100,
  trimHeightMm: 148,
  quantity: 1,
  bleedMm: 0,
  safeMm: 5,
  gapMm: 3,
  allowRotation: true,
  allowScaleDown: false,
  assetShortagePolicy: 'blank',
  aspectRatio: 100 / 148,
};

test('collects fixed product dimensions and quantity without enabling scaling', async () => {
  const user = userEvent.setup();
  const create = vi.fn<(spec: FixedProductCreationSpec) => void>();
  function Harness() {
    const [spec, setSpec] = useState(startingSpec);
    return (
      <ProductCreator
        mode="fixed-size-fixed-quantity"
        spec={spec}
        assetCount={1}
        onChange={setSpec}
        onCreate={() => create(spec)}
      />
    );
  }
  render(<Harness />);
  const quantity = screen.getByRole('spinbutton', { name: '数量' });
  await user.clear(quantity);
  await user.type(quantity, '3');
  await user.click(screen.getByRole('button', { name: '创建成品' }));
  expect(create).toHaveBeenCalledWith({ ...startingSpec, quantity: 3 });
});

test('collects an explicit independent cutting channel and validates its width', async () => {
  const user = userEvent.setup();
  const create = vi.fn<(spec: FixedProductCreationSpec) => void>();
  function Harness() {
    const [spec, setSpec] = useState(startingSpec);
    return (
      <ProductCreator
        mode="fixed-size-fixed-quantity"
        spec={spec}
        assetCount={0}
        onChange={setSpec}
        onCreate={() => create(spec)}
      />
    );
  }
  render(<Harness />);
  await user.selectOptions(
    screen.getByRole('combobox', { name: '间距与裁切策略' }),
    'independent-channel',
  );
  expect(screen.getByText('独立裁切通道宽度必须大于 0 mm。')).toBeTruthy();
  const channel = screen.getByRole('spinbutton', { name: '裁切通道宽度' });
  await user.clear(channel);
  await user.type(channel, '2.5');
  await user.click(screen.getByRole('button', { name: '创建成品' }));
  expect(create).toHaveBeenCalledWith({
    ...startingSpec,
    spacingStrategy: 'independent-channel',
    cuttingChannelMm: 2.5,
  });
});
