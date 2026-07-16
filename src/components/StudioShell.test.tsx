import { render, screen, within } from '@testing-library/react';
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

  for (const name of [
    '新建项目',
    '打开工程文件',
    '保存完整工程包',
    '保存轻量工程 JSON',
    '导入图片',
    '导出',
  ]) {
    const button = screen.getByRole('button', { name });
    if (!(button instanceof HTMLButtonElement)) throw new Error(`${name} must be a button`);
    expect(button.disabled).toBe(false);
  }
});

test('opens a confirmation dialog before replacing the current project', async () => {
  const user = userEvent.setup();
  render(<StudioShell persistenceEnabled={false} />);
  await user.click(screen.getByRole('button', { name: '新建项目' }));
  const dialog = screen.getByRole('dialog', { name: '新建项目' });
  expect(dialog).toBeTruthy();
  expect(within(dialog).getByRole('textbox', { name: '项目名称' })).toHaveProperty(
    'value',
    '未命名拼版',
  );
  await user.click(screen.getByRole('button', { name: '取消' }));
  expect(screen.queryByRole('dialog', { name: '新建项目' })).toBeNull();
});

test('undoes and redoes project edits globally outside text inputs', async () => {
  const user = userEvent.setup();
  render(<StudioShell persistenceEnabled={false} />);
  const projectName = screen.getByRole('textbox', { name: '项目名称' });
  await user.clear(projectName);
  await user.type(projectName, '快捷键测试');
  await user.tab();
  expect(screen.getByText('快捷键测试')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: '放大' }));
  await user.keyboard('{Control>}z{/Control}');
  expect(screen.getByText('未命名拼版')).toBeTruthy();
  await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
  expect(screen.getByText('快捷键测试')).toBeTruthy();
});

test('opens the reusable print-condition editor from the toolbar', async () => {
  const user = userEvent.setup();
  render(<StudioShell persistenceEnabled={false} />);

  await user.click(screen.getByRole('button', { name: '纸张与打印条件' }));
  expect(screen.getByRole('dialog', { name: '纸张与打印条件' })).toBeTruthy();
  expect(screen.getByRole('combobox', { name: '配置库' })).toBeTruthy();
});

test('opens the same print-condition editor from page properties', async () => {
  const user = userEvent.setup();
  render(<StudioShell persistenceEnabled={false} />);

  await user.click(screen.getByRole('button', { name: '编辑打印条件' }));
  expect(screen.getByRole('dialog', { name: '纸张与打印条件' })).toBeTruthy();
  expect(screen.getByRole('combobox', { name: '配置库' })).toBeTruthy();
});

test('opens the print reference from the toolbar and closes it with Escape', async () => {
  const user = userEvent.setup();
  render(<StudioShell persistenceEnabled={false} />);

  const helpButton = screen.getByRole('button', { name: '帮助' });
  await user.click(helpButton);
  expect(screen.getByRole('dialog', { name: '印前参考' })).toBeTruthy();
  expect(screen.getByText('版本 0.9.0-beta.1')).toBeTruthy();
  expect(screen.getByText(/16-bit RGB TIFF/)).toBeTruthy();

  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog', { name: '印前参考' })).toBeNull();
  expect(document.activeElement).toBe(helpButton);
});

test('fits the complete paper to the measured canvas viewport', async () => {
  const user = userEvent.setup();
  const { container } = render(<StudioShell persistenceEnabled={false} />);
  const viewport = container.querySelector('.canvas-viewport');
  if (!(viewport instanceof HTMLDivElement)) throw new Error('Canvas viewport is missing');
  Object.defineProperties(viewport, {
    clientWidth: { configurable: true, value: 800 },
    clientHeight: { configurable: true, value: 640 },
  });

  await user.click(screen.getByRole('button', { name: '适合页面' }));

  expect(screen.getByText('92%')).toBeTruthy();
  const stage = container.querySelector('.paper-stage');
  if (!(stage instanceof HTMLDivElement)) throw new Error('Paper stage is missing');
  expect(Number.parseFloat(stage.style.width)).toBeCloseTo(210 * 2 * (544 / 594), 8);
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
  expect(screen.getByRole('toolbar', { name: '选区排列' })).toBeTruthy();
  expect(screen.getByRole('button', { name: '水平等间距' })).toHaveProperty('disabled', false);
});
