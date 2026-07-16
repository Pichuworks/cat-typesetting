import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import type { PrintConditionProfile } from '@/domain/print-profile';
import { getFactoryPrintProfile } from '@/presets';
import { PrintProfileDialog } from './PrintProfileDialog';

const p708 = () => getFactoryPrintProfile('epson-p708-a4-example');

const renderDialog = (onApply = vi.fn<(profile: PrintConditionProfile) => void>()) => {
  render(
    <PrintProfileDialog
      currentProfile={p708()}
      persistenceEnabled={false}
      onApply={onApply}
      onClose={() => undefined}
    />,
  );
  return onApply;
};

test('shows the P708 factory profile and its derived printable geometry', () => {
  renderDialog();

  expect(screen.getByRole('dialog', { name: '纸张与打印条件' })).toBeTruthy();
  expect(screen.getByRole('combobox', { name: '配置库' })).toHaveProperty(
    'value',
    'factory:epson-p708-a4-example',
  );
  expect(screen.getByText('示例值，可编辑；请按介质、进纸方式和驱动条件实测。')).toBeTruthy();
  expect(
    within(screen.getByRole('region', { name: '换算 Printable Box' })).getByText(/204 × 291 mm/),
  ).toBeTruthy();
});

test('promotes an edited factory profile to a user profile without silently changing geometry', async () => {
  const user = userEvent.setup();
  const apply = renderDialog();
  const hardInsets = screen.getByRole('group', { name: '机械硬边距（进纸相对）' });
  const leading = within(hardInsets).getByRole('spinbutton', { name: '前端 Leading' });

  await user.clear(leading);
  await user.type(leading, '4');
  await user.tab();

  expect(screen.getByRole('combobox', { name: '配置库' })).toHaveProperty('value', 'draft');
  expect(
    within(screen.getByRole('region', { name: '换算 Printable Box' })).getByText(/204 × 290 mm/),
  ).toBeTruthy();
  const qualityInsets = screen.getByRole('group', { name: '质量警告边距（进纸相对）' });
  expect(within(qualityInsets).getByRole('spinbutton', { name: '前端 Leading' })).toHaveProperty(
    'value',
    '4',
  );

  await user.click(screen.getByRole('button', { name: '应用到项目' }));
  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply.mock.calls[0]?.[0]).toMatchObject({
    source: 'user-created',
    hardInsetsFeedRelativeMm: { leading: 4, trailing: 3, crossLeft: 3, crossRight: 3 },
  });
});

test('reports invalid printable geometry and does not apply it', async () => {
  const user = userEvent.setup();
  const apply = renderDialog();
  const hardInsets = screen.getByRole('group', { name: '机械硬边距（进纸相对）' });
  const leading = within(hardInsets).getByRole('spinbutton', { name: '前端 Leading' });

  await user.clear(leading);
  await user.type(leading, '300');
  await user.tab();
  await user.click(screen.getByRole('button', { name: '应用到项目' }));

  expect(screen.getByRole('alert').textContent).toContain('配置无法应用');
  expect(apply).not.toHaveBeenCalled();
});

test('rejects a quality warning inset smaller than the corresponding hard inset', async () => {
  const user = userEvent.setup();
  const apply = renderDialog();
  const qualityInsets = screen.getByRole('group', { name: '质量警告边距（进纸相对）' });
  const leading = within(qualityInsets).getByRole('spinbutton', { name: '前端 Leading' });

  await user.clear(leading);
  await user.type(leading, '2');
  await user.tab();
  await user.click(screen.getByRole('button', { name: '应用到项目' }));

  expect(screen.getByRole('alert').textContent).toContain('配置无法应用');
  expect(apply).not.toHaveBeenCalled();
});

test('copies profiles and can explicitly mark the draft as measured', async () => {
  const user = userEvent.setup();
  const apply = renderDialog();

  await user.click(screen.getByRole('button', { name: '复制配置' }));
  expect(screen.getByRole('textbox', { name: '配置名称' })).toHaveProperty(
    'value',
    'Epson P708 / A4 / 示例值 副本',
  );
  await user.click(screen.getByRole('button', { name: '保存实测配置' }));

  expect(apply).toHaveBeenCalledTimes(1);
  expect(apply.mock.calls[0]?.[0]).toMatchObject({
    source: 'measured',
    exampleValueNotice: false,
    requiresMeasurement: false,
  });
  expect(screen.getByRole('status').textContent).toContain('实测配置已保存并应用');
});

test('exposes the profile library commands with accessible names', () => {
  renderDialog();

  for (const name of [
    '新建配置',
    '复制配置',
    '导入 JSON',
    '导出 JSON',
    '删除本地配置',
    '下载校准页 PDF',
    '关闭打印条件',
  ]) {
    expect(screen.getByRole('button', { name })).toBeTruthy();
  }

  for (const name of [
    'Epson Print Layout',
    'Epson 驱动',
    'Canon 驱动',
    'Fiery',
    '通用工作流',
    'Printable Box 栅格画布',
    'Paper Box 整页 PDF',
    '适合可打印区域',
    '实际尺寸（100%）',
    '不缩放',
  ]) {
    expect(screen.getByRole('option', { name })).toBeTruthy();
  }
});
