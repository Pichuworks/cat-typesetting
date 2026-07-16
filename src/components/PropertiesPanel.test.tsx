import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { makeProject } from '../tests/builders';
import { PropertiesPanel } from './PropertiesPanel';

const renderPanel = (project = makeProject()) => {
  const onChangeImagePlacement = vi.fn();
  const onChangeImageCrop = vi.fn();
  const onChangeCropMarks = vi.fn();
  const onChangeImpositionInsets = vi.fn();
  const onChangeProjectName = vi.fn();
  const onEditPrintProfile = vi.fn();
  const onChangeItemRect = vi.fn();
  const onChangeItemAspectRatioLocked = vi.fn();
  const onChangeItemLocked = vi.fn();
  const onDuplicateItem = vi.fn();
  const onRotateItem = vi.fn();
  const onChangeItemBleed = vi.fn();
  const onChangeItemSafe = vi.fn();
  const onChangeItemAsset = vi.fn();
  const onBeginImageEdit = vi.fn();
  const onCommitImageEdit = vi.fn();
  const onRelinkProfile = vi.fn();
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
      onChangeItemBleed={onChangeItemBleed}
      onChangeItemSafe={onChangeItemSafe}
      onChangeItemAsset={onChangeItemAsset}
      onChangeImagePlacement={onChangeImagePlacement}
      onChangeImageCrop={onChangeImageCrop}
      onChangeCropMarks={onChangeCropMarks}
      onChangeImpositionInsets={onChangeImpositionInsets}
      onChangeProjectName={onChangeProjectName}
      onEditPrintProfile={onEditPrintProfile}
      onBeginImageEdit={onBeginImageEdit}
      onCommitImageEdit={onCommitImageEdit}
      relinkingProfileId={undefined}
      onRelinkProfile={onRelinkProfile}
      profileImporting={false}
      onImportProfile={vi.fn()}
      onCancelProfileImport={vi.fn()}
      onClose={vi.fn()}
    />,
  );
  return {
    onChangeImagePlacement,
    onChangeImageCrop,
    onChangeCropMarks,
    onChangeImpositionInsets,
    onChangeProjectName,
    onEditPrintProfile,
    onChangeItemRect,
    onChangeItemAspectRatioLocked,
    onChangeItemLocked,
    onDuplicateItem,
    onRotateItem,
    onChangeItemBleed,
    onChangeItemSafe,
    onChangeItemAsset,
    onBeginImageEdit,
    onCommitImageEdit,
    onRelinkProfile,
  };
};

test('renames the project from page properties and rejects an empty name', () => {
  const project = makeProject();
  const callbacks = renderPanel(project);
  const name = screen.getByRole('textbox', { name: '项目名称' });
  fireEvent.change(name, { target: { value: '  夏季明信片  ' } });
  fireEvent.blur(name);
  expect(callbacks.onChangeProjectName).toHaveBeenCalledWith('夏季明信片');

  fireEvent.change(name, { target: { value: '   ' } });
  fireEvent.blur(name);
  expect(callbacks.onChangeProjectName).toHaveBeenCalledTimes(1);
  expect((name as HTMLInputElement).value).toBe(project.name);
});

test('assigns and clears the selected product image through a keyboard-accessible resource list', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.assets.push({
    ...project.assets[0]!,
    id: 'asset-2',
    name: 'replacement.png',
    blobKey: 'asset:asset-2',
  });
  const callbacks = renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));

  const resource = screen.getByRole('combobox', { name: '图片资源' });
  expect((resource as HTMLSelectElement).value).toBe('asset-1');
  await user.selectOptions(resource, 'asset-2');
  expect(callbacks.onChangeItemAsset).toHaveBeenLastCalledWith('item-1', 'asset-2');
  await user.selectOptions(resource, '');
  expect(callbacks.onChangeItemAsset).toHaveBeenLastCalledWith('item-1', undefined);
});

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

test('edits linked project imposition insets and rejects exhausted available area', () => {
  const project = makeProject();
  const callbacks = renderPanel(project);

  const top = screen.getByRole('spinbutton', { name: '整版安全余量·上' });
  fireEvent.change(top, { target: { value: '5' } });
  fireEvent.blur(top);
  expect(callbacks.onChangeImpositionInsets).toHaveBeenCalledWith({
    top: 5,
    right: 5,
    bottom: 5,
    left: 5,
  });

  const right = screen.getByRole('spinbutton', { name: '整版安全余量·右' });
  fireEvent.change(right, { target: { value: '200' } });
  fireEvent.blur(right);
  expect(callbacks.onChangeImpositionInsets).toHaveBeenCalledTimes(1);
  if (!(right instanceof HTMLInputElement)) throw new Error('Imposition right input is missing');
  expect(right.valueAsNumber).toBe(project.impositionInsetsMm.right);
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

test('classifies effective PPI with the persisted project thresholds', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.ppiThresholds = { high: 700, normal: 600, low: 580 };
  renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));
  expect(screen.getByText(/575\.09 × 575\.09 PPI · 警告/)).toBeTruthy();
});

test('edits linked Bleed and independent Safe insets without accepting impossible Safe values', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  const callbacks = renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));

  const bleedTop = screen.getByRole('spinbutton', { name: 'Bleed 出血·上' });
  fireEvent.change(bleedTop, { target: { value: '3' } });
  fireEvent.blur(bleedTop);
  expect(callbacks.onChangeItemBleed).toHaveBeenCalledWith('item-1', {
    top: 3,
    right: 3,
    bottom: 3,
    left: 3,
  });

  await user.click(screen.getByRole('checkbox', { name: 'Safe 安全边距联动四边' }));
  const safeLeft = screen.getByRole('spinbutton', { name: 'Safe 安全边距·左' });
  fireEvent.change(safeLeft, { target: { value: '6' } });
  fireEvent.blur(safeLeft);
  expect(callbacks.onChangeItemSafe).toHaveBeenCalledWith('item-1', {
    ...project.items[0]!.safeInsetsMm,
    left: 6,
  });

  const safeRight = screen.getByRole('spinbutton', { name: 'Safe 安全边距·右' });
  fireEvent.change(safeRight, { target: { value: '200' } });
  fireEvent.blur(safeRight);
  expect(callbacks.onChangeItemSafe).toHaveBeenCalledTimes(1);
  if (!(safeRight instanceof HTMLInputElement)) throw new Error('Safe right input is missing');
  expect(safeRight.valueAsNumber).toBe(5);
});

test('disables Bleed and Safe geometry for a locked product', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.items[0] = { ...project.items[0]!, locked: true };
  renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));

  for (const group of ['Bleed 出血', 'Safe 安全边距']) {
    const linked = screen.getByRole('checkbox', { name: `${group}联动四边` });
    if (!(linked instanceof HTMLInputElement)) throw new Error(`${group} link control is missing`);
    expect(linked.disabled).toBe(true);
    for (const side of ['上', '右', '下', '左']) {
      const input = screen.getByRole('spinbutton', { name: `${group}·${side}` });
      if (!(input instanceof HTMLInputElement))
        throw new Error(`${group} ${side} input is missing`);
      expect(input.disabled).toBe(true);
    }
  }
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

test('locks the crop ratio and resets the complete source window', async () => {
  const user = userEvent.setup();
  const project = makeProject();
  project.items[0]!.placement = {
    ...project.items[0]!.placement!,
    crop: { x: 0.1, y: 0.2, width: 0.4, height: 0.2 },
    cropAspectRatioLocked: true,
  };
  const callbacks = renderPanel(project);
  await user.click(screen.getByRole('tab', { name: '成品' }));

  fireEvent.change(screen.getByLabelText('裁切宽度'), { target: { value: '60' } });
  fireEvent.blur(screen.getByLabelText('裁切宽度'));
  expect(callbacks.onChangeImageCrop).toHaveBeenCalledWith('item-1', {
    x: 0.1,
    y: 0.2,
    width: 0.6,
    height: 0.3,
  });

  await user.click(screen.getByRole('checkbox', { name: '锁定裁切比例' }));
  expect(callbacks.onChangeImagePlacement).toHaveBeenCalledWith('item-1', {
    cropAspectRatioLocked: false,
  });
  await user.click(screen.getByRole('button', { name: '重置裁切' }));
  expect(callbacks.onChangeImageCrop).toHaveBeenCalledWith('item-1', {
    x: 0,
    y: 0,
    width: 1,
    height: 1,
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

test('reports crop-mark feasibility against the same Imposition Box used for export', () => {
  const project = makeProject();
  project.impositionInsetsMm = { top: 17, right: 17, bottom: 17, left: 17 };
  project.items[0]!.trimBoxMm = { x: 21, y: 30, width: 100, height: 148 };

  renderPanel(project);

  const status = screen.getByRole('status');
  expect(status.getAttribute('data-fit')).toBe('false');
  expect(status.textContent).toContain('加工条件不足');
  expect(screen.getByText(/裁切标记超出 Imposition Box/)).toBeTruthy();
});
