import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { makeProject } from '../tests/builders';
import { AssetPanel } from './AssetPanel';

test('shows persisted asset metadata, preview, and usage state', () => {
  const asset = makeProject().assets[0]!;
  const { container } = render(
    <AssetPanel
      open
      drawer={false}
      assets={[{ asset, objectUrl: 'blob:preview-1', usedCount: 2 }]}
      lifecycle="ready"
      importing={undefined}
      message={undefined}
      onFiles={vi.fn()}
      onCancelImport={vi.fn()}
      onClose={vi.fn()}
    />,
  );

  expect(screen.getByText('postcard.tif')).toBeTruthy();
  expect(screen.getByText('2400 × 3600 px · 8-bit')).toBeTruthy();
  expect(screen.getByText('600 × 600 PPI')).toBeTruthy();
  expect(screen.getByText('已使用 2 次')).toBeTruthy();
  expect(container.querySelector('.asset-thumbnail img')?.getAttribute('src')).toBe(
    'blob:preview-1',
  );
});

test('makes missing assets explicit without manufacturing a preview URL', () => {
  const linked = makeProject().assets[0]!;
  const asset = { ...linked, relinkState: 'missing' as const };
  render(
    <AssetPanel
      open
      drawer={false}
      assets={[{ asset, usedCount: 0 }]}
      lifecycle="ready"
      importing={undefined}
      message={undefined}
      onFiles={vi.fn()}
      onCancelImport={vi.fn()}
      onClose={vi.fn()}
    />,
  );

  expect(screen.getByText('原始文件缺失')).toBeTruthy();
  expect(screen.queryByRole('img', { hidden: true })).toBeNull();
});
