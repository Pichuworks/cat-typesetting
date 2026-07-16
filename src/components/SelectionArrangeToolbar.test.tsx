import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { SelectionArrangeToolbar } from './SelectionArrangeToolbar';

test('offers alignment for two products and reserves distribution for three', async () => {
  const user = userEvent.setup();
  const onAlign = vi.fn();
  const onDistribute = vi.fn();
  const onCenterInImposition = vi.fn();
  const { rerender } = render(
    <SelectionArrangeToolbar
      selectedCount={2}
      disabled={false}
      onAlign={onAlign}
      onDistribute={onDistribute}
      onCenterInImposition={onCenterInImposition}
      onDelete={() => undefined}
    />,
  );

  await user.click(screen.getByRole('button', { name: '左对齐' }));
  expect(onAlign).toHaveBeenCalledWith('left');
  expect(screen.getByRole('button', { name: '水平等间距' })).toHaveProperty('disabled', true);

  rerender(
    <SelectionArrangeToolbar
      selectedCount={3}
      disabled={false}
      onAlign={onAlign}
      onDistribute={onDistribute}
      onCenterInImposition={onCenterInImposition}
      onDelete={() => undefined}
    />,
  );
  await user.click(screen.getByRole('button', { name: '水平等间距' }));
  expect(onDistribute).toHaveBeenCalledWith('horizontal');
});

test('offers Imposition Box centring for one selected product', async () => {
  const user = userEvent.setup();
  const onCenterInImposition = vi.fn();
  render(
    <SelectionArrangeToolbar
      selectedCount={1}
      disabled={false}
      onAlign={() => undefined}
      onDistribute={() => undefined}
      onCenterInImposition={onCenterInImposition}
      onDelete={() => undefined}
    />,
  );

  expect(screen.queryByRole('button', { name: '左对齐' })).toBeNull();
  await user.click(screen.getByRole('button', { name: '在 Imposition Box 中水平居中' }));
  await user.click(screen.getByRole('button', { name: '在 Imposition Box 中垂直居中' }));
  expect(onCenterInImposition.mock.calls).toEqual([['horizontal'], ['vertical']]);
});

test('disables every arrangement when the selection contains a locked product', () => {
  render(
    <SelectionArrangeToolbar
      selectedCount={3}
      disabled
      onAlign={() => undefined}
      onDistribute={() => undefined}
      onCenterInImposition={() => undefined}
      onDelete={() => undefined}
    />,
  );
  const toolbar = screen.getByRole('toolbar', { name: '选区排列' });
  expect(Array.from(toolbar.querySelectorAll('button')).every((button) => button.disabled)).toBe(
    true,
  );
});

test('deletes an unlocked selection and disables deletion for locked products', async () => {
  const user = userEvent.setup();
  const onDelete = vi.fn();
  const { rerender } = render(
    <SelectionArrangeToolbar
      selectedCount={1}
      disabled={false}
      onAlign={() => undefined}
      onDistribute={() => undefined}
      onCenterInImposition={() => undefined}
      onDelete={onDelete}
    />,
  );
  await user.click(screen.getByRole('button', { name: '删除所选成品' }));
  expect(onDelete).toHaveBeenCalledTimes(1);

  rerender(
    <SelectionArrangeToolbar
      selectedCount={1}
      disabled
      onAlign={() => undefined}
      onDistribute={() => undefined}
      onCenterInImposition={() => undefined}
      onDelete={onDelete}
    />,
  );
  expect(screen.getByRole('button', { name: '删除所选成品' })).toHaveProperty('disabled', true);
});
