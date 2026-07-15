import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { StudioShell } from './StudioShell';

test('renders the desktop editor regions with Chinese accessible labels', () => {
  render(<StudioShell />);

  expect(screen.getByRole('toolbar', { name: '项目工具栏' })).toBeTruthy();
  expect(screen.getByRole('region', { name: '资源库' })).toBeTruthy();
  expect(screen.getByRole('region', { name: '拼版画布' })).toBeTruthy();
  expect(screen.getByRole('region', { name: '属性面板' })).toBeTruthy();
  expect(screen.getByRole('status', { name: '项目状态' }).textContent).toContain('Printable Box');
});

test('exposes the primary project and import commands', () => {
  render(<StudioShell />);

  for (const name of ['新建项目', '打开项目', '保存项目', '导入图片', '导出']) {
    const button = screen.getByRole('button', { name });
    if (!(button instanceof HTMLButtonElement)) throw new Error(`${name} must be a button`);
    expect(button.disabled).toBe(false);
  }
});
