import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { GuideToolbar } from './GuideToolbar';

const callbacks = () => ({
  onAdd: vi.fn(),
  onBeginPositionEdit: vi.fn(),
  onChangePosition: vi.fn(),
  onCommitPositionEdit: vi.fn(),
  onCancelPositionEdit: vi.fn(),
  onToggleLocked: vi.fn(),
  onDelete: vi.fn(),
});

test('adds both guide axes and edits an unlocked position transactionally', async () => {
  const user = userEvent.setup();
  const handlers = callbacks();
  render(
    <GuideToolbar
      selectedGuide={{ id: 'guide-1', axis: 'vertical', positionMm: 42, locked: false }}
      maximumMm={210}
      {...handlers}
    />,
  );

  await user.click(screen.getByRole('button', { name: '添加垂直辅助线' }));
  await user.click(screen.getByRole('button', { name: '添加水平辅助线' }));
  expect(handlers.onAdd).toHaveBeenNthCalledWith(1, 'vertical');
  expect(handlers.onAdd).toHaveBeenNthCalledWith(2, 'horizontal');

  const position = screen.getByRole('spinbutton', { name: '辅助线位置' });
  await user.click(position);
  fireEvent.change(position, { target: { value: '55.5' } });
  await user.tab();
  expect(handlers.onBeginPositionEdit).toHaveBeenCalledOnce();
  expect(handlers.onChangePosition).toHaveBeenLastCalledWith(55.5);
  expect(handlers.onCommitPositionEdit).toHaveBeenCalledOnce();
});

test('disables position and deletion while exposing the unlock command', () => {
  const handlers = callbacks();
  render(
    <GuideToolbar
      selectedGuide={{ id: 'guide-1', axis: 'horizontal', positionMm: 80, locked: true }}
      maximumMm={297}
      {...handlers}
    />,
  );

  expect(screen.getByRole('spinbutton', { name: '辅助线位置' })).toHaveProperty('disabled', true);
  expect(screen.getByRole('button', { name: '删除辅助线' })).toHaveProperty('disabled', true);
  expect(screen.getByRole('button', { name: '解锁辅助线' })).toBeTruthy();
});
