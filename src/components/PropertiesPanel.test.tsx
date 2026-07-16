import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { makeProject } from '../tests/builders';
import { PropertiesPanel } from './PropertiesPanel';

const renderPanel = (project = makeProject()) => {
  const onChangeImagePlacement = vi.fn();
  const onChangeImageCrop = vi.fn();
  const onChangeCropMarks = vi.fn();
  const onEditPrintProfile = vi.fn();
  const onChangeItemRect = vi.fn();
  const onChangeItemAspectRatioLocked = vi.fn();
  const onChangeItemLocked = vi.fn();
  const onDuplicateItem = vi.fn();
  const onRotateItem = vi.fn();
  const onBeginImageEdit = vi.fn();
  const onCommitImageEdit = vi.fn();
  render(
    <PropertiesPanel
      open
      drawer={false}
      project={project}
      selectedItem={project.items[0]!}
      onChangeItemRect={onChangeItemRect}
      onChangeItemAspectRatioLocked={onChangeItemAspectRatioLocked}
      onChangeItemLocked={onChangeItemLocked}
      onDuplicateItem={onDuplicateItem}
      onRotateItem={onRotateItem}
      onChangeImagePlacement={onChangeImagePlacement}
      onChangeImageCrop={onChangeImageCrop}
      onChangeCropMarks={onChangeCropMarks}
      onEditPrintProfile={onEditPrintProfile}
      onBeginImageEdit={onBeginImageEdit}
      onCommitImageEdit={onCommitImageEdit}
      onClose={vi.fn()}
    />,
  );
  return {
    onChangeImagePlacement,
    onChangeImageCrop,
    onChangeCropMarks,
    onEditPrintProfile,
    onChangeItemRect,
    onChangeItemAspectRatioLocked,
    onChangeItemLocked,
    onDuplicateItem,
    onRotateItem,
    onBeginImageEdit,
    onCommitImageEdit,
  };
};

test('opens the real print-condition editor and only labels example profiles', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  const callbacks = renderPanel(project);

  expect(screen.queryByRole('combobox', { name: '配置' })).toBeNull();
  expect(screen.getByText(project.printProfile.name)).toBeTruthy();
  expect(screen.getByText('示例值，可编辑；请按介质和进纸条件实测。')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: '编辑打印条件' }));
  expect(callbacks.onEditPrintProfile).toHaveBeenCalledTimes(1);
});

test('does not label a measured print profile as an example', () => {
  const project = makeProject();
  project.printProfile = {
    ...project.printProfile,
    source: 'measured',
    exampleValueNotice: false,
    requiresMeasurement: false,
  };
  renderPanel(project);

  expect(screen.queryByText('示例值，可编辑；请按介质和进纸条件实测。')).toBeNull();
});

test('locks product aspect ratio during numeric resize and exposes product rotation', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  const item = project.items[0]!;
  const callbacks = renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));

  const width = screen.getByRole('spinbutton', { name: '宽度' });
  fireEvent.change(width, { target: { value: '120' } });
  fireEvent.blur(width);
  expect(callbacks.onChangeItemRect).toHaveBeenCalledWith(item, {
    ...item.trimBoxMm,
    width: 120,
    height: (120 * item.trimBoxMm.height) / item.trimBoxMm.width,
  });

  await user.click(screen.getByRole('checkbox', { name: '锁定宽高比' }));
  expect(callbacks.onChangeItemAspectRatioLocked).toHaveBeenCalledWith(item.id, false);
  await user.click(screen.getByRole('button', { name: '成品旋转 90°' }));
  expect(callbacks.onRotateItem).toHaveBeenCalledWith(item.id);
});

test('duplicates and locks the selected product from geometry controls', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  const item = project.items[0]!;
  const callbacks = renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));

  await user.click(screen.getByRole('button', { name: '复制成品' }));
  expect(callbacks.onDuplicateItem).toHaveBeenCalledWith(item.id);
  await user.click(screen.getByRole('checkbox', { name: '锁定成品' }));
  expect(callbacks.onChangeItemLocked).toHaveBeenCalledWith(item.id, true);
});

test('edits image fit and bleed independently from product geometry', async () => {
  const user = userEvent.setup();
  const callbacks = renderPanel();
  await user.click(screen.getByRole('tab', { name: '成品' }));

  await user.selectOptions(screen.getByLabelText('适配方式'), 'contain');
  await user.selectOptions(screen.getByLabelText('出血图像'), 'trim-only');
  expect(callbacks.onChangeImagePlacement).toHaveBeenCalledWith('item-1', {
    fitMode: 'contain',
  });
  expect(callbacks.onChangeImagePlacement).toHaveBeenCalledWith('item-1', {
    bleedMode: 'trim-only',
  });
  expect(screen.getByText(/575\.09 × 575\.09 PPI · 正常/)).toBeTruthy();
});

test('coalesces slider changes through one focus transaction and exposes crop controls', async () => {
  const user = userEvent.setup();
  const callbacks = renderPanel();
  await user.click(screen.getByRole('tab', { name: '成品' }));

  const zoom = screen.getByLabelText('内容缩放');
  fireEvent.focus(zoom);
  fireEvent.change(zoom, { target: { value: '1.25' } });
  fireEvent.blur(zoom);
  expect(callbacks.onBeginImageEdit).toHaveBeenCalledTimes(1);
  expect(callbacks.onChangeImagePlacement).toHaveBeenCalledWith('item-1', { zoom: 1.25 });
  expect(callbacks.onCommitImageEdit).toHaveBeenCalledTimes(1);

  fireEvent.change(screen.getByLabelText('裁切宽度'), { target: { value: '80' } });
  fireEvent.blur(screen.getByLabelText('裁切宽度'));
  expect(callbacks.onChangeImageCrop).toHaveBeenCalledWith('item-1', {
    x: 0,
    y: 0,
    width: 0.8,
    height: 1,
  });
});

test('clamps every crop edge to normalized source bounds', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.items[0]!.placement = {
    ...project.items[0]!.placement!,
    crop: { x: 0.2, y: 0.3, width: 0.5, height: 0.4 },
  };
  const callbacks = renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));

  const changes = [
    ['裁切 X', '90'],
    ['裁切 Y', '90'],
    ['裁切宽度', '90'],
    ['裁切高度', '90'],
  ] as const;
  for (const [label, value] of changes) {
    const input = screen.getByLabelText(label);
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
  }

  expect(callbacks.onChangeImageCrop).toHaveBeenNthCalledWith(1, 'item-1', {
    x: 0.5,
    y: 0.3,
    width: 0.5,
    height: 0.4,
  });
  expect(callbacks.onChangeImageCrop).toHaveBeenNthCalledWith(2, 'item-1', {
    x: 0.2,
    y: 0.6,
    width: 0.5,
    height: 0.4,
  });
  expect(callbacks.onChangeImageCrop).toHaveBeenNthCalledWith(3, 'item-1', {
    x: 0.2,
    y: 0.3,
    width: 0.8,
    height: 0.4,
  });
  expect(callbacks.onChangeImageCrop).toHaveBeenNthCalledWith(4, 'item-1', {
    x: 0.2,
    y: 0.3,
    width: 0.5,
    height: 0.7,
  });
});

test('shows a diagnostic instead of crashing when physical-size PPI is unavailable', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.assets[0] = {
    ...project.assets[0]!,
    embeddedPpiX: undefined,
    embeddedPpiY: undefined,
  };
  project.items[0]!.placement = {
    ...project.items[0]!.placement!,
    fitMode: 'physical-size',
  };
  renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));
  expect(screen.getByRole('alert').textContent).toContain('Embedded horizontal PPI');
});

test('edits crop-mark geometry and exposes only unsupported colours as disabled', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  const callbacks = renderPanel(project);

  expect(screen.getByRole('heading', { name: '裁切标记' })).toBeTruthy();
  await user.selectOptions(screen.getByLabelText('标记策略'), 'shared-grid');
  expect(callbacks.onChangeCropMarks).toHaveBeenCalledWith({
    ...project.cropMarks,
    strategy: 'shared-grid',
  });

  const length = screen.getByRole('spinbutton', { name: '标记长度' });
  fireEvent.change(length, { target: { value: '4.5' } });
  fireEvent.blur(length);
  expect(callbacks.onChangeCropMarks).toHaveBeenCalledWith({
    ...project.cropMarks,
    lengthMm: 4.5,
  });

  await user.selectOptions(screen.getByLabelText('标记策略'), 'per-item');
  expect(callbacks.onChangeCropMarks).toHaveBeenCalledWith({
    ...project.cropMarks,
    strategy: 'per-item',
  });
  await user.selectOptions(screen.getByLabelText('线型'), 'double');
  expect(callbacks.onChangeCropMarks).toHaveBeenCalledWith({
    ...project.cropMarks,
    style: 'double',
  });
  await user.selectOptions(screen.getByLabelText('预留空间'), 'manual');
  expect(callbacks.onChangeCropMarks).toHaveBeenCalledWith({
    ...project.cropMarks,
    reserveSpace: 'manual',
  });
  expect(screen.getByRole('option', { name: '逐项标记' })).toHaveProperty('disabled', false);
  expect(screen.getByRole('option', { name: 'Trim + Bleed 双线' })).toHaveProperty(
    'disabled',
    false,
  );
  expect(screen.getByRole('option', { name: '100K（需要分色管线）' })).toHaveProperty(
    'disabled',
    true,
  );
});
