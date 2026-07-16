import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { NewProjectDialog } from './NewProjectDialog';

test('requires a name and submits its trimmed value', async () => {
  const user = userEvent.setup();
  const onCreate = vi.fn();
  render(<NewProjectDialog initialName="未命名拼版" onCreate={onCreate} onClose={vi.fn()} />);
  const name = screen.getByRole('textbox', { name: '项目名称' });
  expect(document.activeElement).toBe(name);
  await user.clear(name);
  expect(screen.getByRole('button', { name: '创建项目' })).toHaveProperty('disabled', true);
  await user.type(name, '  客户模板  ');
  await user.click(screen.getByRole('button', { name: '创建项目' }));
  expect(onCreate).toHaveBeenCalledWith('客户模板');
});

test('closes without creating on Escape', async () => {
  const user = userEvent.setup();
  const onCreate = vi.fn();
  const onClose = vi.fn();
  render(<NewProjectDialog initialName="未命名拼版" onCreate={onCreate} onClose={onClose} />);
  await user.keyboard('{Escape}');
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onCreate).not.toHaveBeenCalled();
});
