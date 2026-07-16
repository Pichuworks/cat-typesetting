import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { makeProject } from '../tests/builders';
import { AssetPanel } from './AssetPanel';
import { ASSET_DRAG_MIME } from '@/editor/asset-drag';

const dataTransfer = () => {
  const values = new Map<string, string>();
  return {
    effectAllowed: 'none',
    dropEffect: 'none',
    types: [] as string[],
    setData(type: string, value: string) {
      values.set(type, value);
      this.types = [...values.keys()];
    },
    getData: (type: string) => values.get(type) ?? '',
  };
};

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
      profiles={[]}
      inputProfileAssignments={{}}
      onFiles={vi.fn()}
      onRelinkAsset={vi.fn()}
      onDeleteAsset={vi.fn()}
      onChangeInputProfile={vi.fn()}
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

test('publishes linked assets as an application drag payload', () => {
  const asset = makeProject().assets[0]!;
  render(
    <AssetPanel
      open
      drawer={false}
      assets={[{ asset, usedCount: 0 }]}
      lifecycle="ready"
      importing={undefined}
      message={undefined}
      profiles={[]}
      inputProfileAssignments={{}}
      onFiles={vi.fn()}
      onRelinkAsset={vi.fn()}
      onDeleteAsset={vi.fn()}
      onChangeInputProfile={vi.fn()}
      onCancelImport={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  const transfer = dataTransfer();
  const row = screen.getByTestId('asset-asset-1');
  expect(row.getAttribute('draggable')).toBe('true');
  fireEvent.dragStart(row, { dataTransfer: transfer });
  expect(transfer.getData(ASSET_DRAG_MIME)).toBe('asset-1');
  expect(transfer.effectAllowed).toBe('copy');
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
      profiles={[]}
      inputProfileAssignments={{}}
      onFiles={vi.fn()}
      onRelinkAsset={vi.fn()}
      onDeleteAsset={vi.fn()}
      onChangeInputProfile={vi.fn()}
      onCancelImport={vi.fn()}
      onClose={vi.fn()}
    />,
  );

  expect(screen.getByText('原始文件缺失')).toBeTruthy();
  expect(screen.queryByRole('img', { hidden: true })).toBeNull();
});

test('deletes resources and chooses a local replacement for missing originals', async () => {
  const user = userEvent.setup();
  const linked = makeProject().assets[0]!;
  const asset = { ...linked, relinkState: 'missing' as const };
  const onDeleteAsset = vi.fn();
  const onRelinkAsset = vi.fn();
  render(
    <AssetPanel
      open
      drawer={false}
      assets={[{ asset, usedCount: 1 }]}
      lifecycle="ready"
      importing={undefined}
      message={undefined}
      profiles={[]}
      inputProfileAssignments={{}}
      onFiles={vi.fn()}
      onRelinkAsset={onRelinkAsset}
      onDeleteAsset={onDeleteAsset}
      onChangeInputProfile={vi.fn()}
      onCancelImport={vi.fn()}
      onClose={vi.fn()}
    />,
  );

  await user.click(screen.getByRole('button', { name: '删除资源 postcard.tif' }));
  expect(onDeleteAsset).toHaveBeenCalledWith('asset-1');

  await user.click(screen.getByRole('button', { name: '重新链接资源 postcard.tif' }));
  const replacement = new File(['replacement'], 'replacement.tif', { type: 'image/tiff' });
  await user.upload(screen.getByLabelText('选择重新链接文件'), replacement);
  expect(onRelinkAsset).toHaveBeenCalledWith('asset-1', replacement);
});

test('assigns only a linked colour-space-compatible input ICC to an untagged asset', async () => {
  const user = userEvent.setup();
  const base = makeProject();
  const asset = {
    ...base.assets[0]!,
    colorModel: 'cmyk' as const,
    iccProfileResourceId: undefined,
  };
  const cmykProfile = {
    ...base.profiles[0]!,
    id: 'cmyk-profile',
    name: 'CMYK press profile',
    colorSpace: 'cmyk' as const,
  };
  const onChangeInputProfile = vi.fn();
  render(
    <AssetPanel
      open
      drawer={false}
      assets={[{ asset, usedCount: 0 }]}
      lifecycle="ready"
      importing={undefined}
      message={undefined}
      profiles={[base.profiles[0]!, cmykProfile]}
      inputProfileAssignments={{}}
      onFiles={vi.fn()}
      onRelinkAsset={vi.fn()}
      onDeleteAsset={vi.fn()}
      onChangeInputProfile={onChangeInputProfile}
      onCancelImport={vi.fn()}
      onClose={vi.fn()}
    />,
  );

  const select = screen.getByRole('combobox', { name: 'postcard.tif 的输入 ICC' });
  expect(screen.getByRole('option', { name: '需要指定 CMYK ICC' })).toBeTruthy();
  expect(screen.queryByRole('option', { name: 'RGB output profile' })).toBeNull();
  await user.selectOptions(select, 'cmyk-profile');
  expect(onChangeInputProfile).toHaveBeenCalledWith('asset-1', 'cmyk-profile');
});
