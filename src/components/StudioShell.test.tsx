import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';
import { StudioShell } from './StudioShell';

test('renders the desktop editor regions with Chinese accessible labels', () => {
  render(<StudioShell persistenceEnabled={false} />);

  expect(screen.getByRole('toolbar', { name: '项目工具栏' })).toBeTruthy();
  expect(screen.getByRole('region', { name: '资源库' })).toBeTruthy();
  expect(screen.getByRole('region', { name: '拼版画布' })).toBeTruthy();
  expect(screen.getByRole('region', { name: '属性面板' })).toBeTruthy();
  expect(screen.getByRole('status', { name: '项目状态' }).textContent).toContain('Printable Box');
});

test('exposes the primary project and import commands', () => {
  render(<StudioShell persistenceEnabled={false} />);

  for (const name of ['新建项目', '打开项目', '保存项目', '导入图片', '导出']) {
    const button = screen.getByRole('button', { name });
    if (!(button instanceof HTMLButtonElement)) throw new Error(`${name} must be a button`);
    expect(button.disabled).toBe(false);
  }
});

test('opens the reusable print-condition editor from the toolbar', async () => {
  const user = userEvent.setup();
  render(<StudioShell persistenceEnabled={false} />);

  await user.click(screen.getByRole('button', { name: '纸张与打印条件' }));
  expect(screen.getByRole('dialog', { name: '纸张与打印条件' })).toBeTruthy();
  expect(screen.getByRole('combobox', { name: '配置库' })).toBeTruthy();
});

test('creates and automatically lays out three postcards from the imposition workflow', async () => {
  const user = userEvent.setup();
  const { container } = render(<StudioShell persistenceEnabled={false} />);
  await user.selectOptions(screen.getByRole('combobox', { name: '预留空间' }), 'none');
  await user.click(screen.getByRole('button', { name: '拼版方式' }));
  expect(screen.getByRole('dialog', { name: '自动拼版' })).toBeTruthy();
  const quantity = screen.getByRole('spinbutton', { name: '数量' });
  await user.clear(quantity);
  await user.type(quantity, '3');
  await user.click(screen.getByRole('button', { name: '创建成品' }));
  expect(screen.getByText('当前 3 个成品')).toBeTruthy();
  await user.click(screen.getByRole('button', { name: '自动拼版' }));
  expect(container.querySelectorAll('.product-item')).toHaveLength(3);
  expect(screen.getByText('几何可放置')).toBeTruthy();
  expect(screen.getByRole('toolbar', { name: '多选排列' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '水平等间距' })).toHaveProperty('disabled', false);
});
