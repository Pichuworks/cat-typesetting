import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { Toolbar } from './Toolbar';

const renderToolbar = (cancellable: boolean) => {
  const onCancelProjectFile = vi.fn();
  render(
    <Toolbar
      zoom={1}
      canUndo={false}
      canRedo={false}
      onZoomChange={vi.fn()}
      onFitPage={vi.fn()}
      onUndo={vi.fn()}
      onRedo={vi.fn()}
      onOpenLayout={vi.fn()}
      onOpenPrintProfile={vi.fn()}
      onToggleAssets={vi.fn()}
      onToggleProperties={vi.fn()}
      onExport={vi.fn()}
      onOpenHelp={vi.fn()}
      onNewProject={vi.fn()}
      onOpenProject={vi.fn()}
      onSaveProject={vi.fn()}
      onSaveProjectJson={vi.fn()}
      onCancelProjectFile={onCancelProjectFile}
      projectFileBusy={cancellable}
      projectFileCancellable={cancellable}
    />,
  );
  return onCancelProjectFile;
};

test('replaces package save with an enabled cancel command while streaming', () => {
  const onCancel = renderToolbar(true);
  expect(screen.queryByRole('button', { name: '保存完整工程包' })).toBeNull();
  const cancel = screen.getByRole('button', { name: '取消保存完整工程包' });
  expect(cancel).toHaveProperty('disabled', false);
  fireEvent.click(cancel);
  expect(onCancel).toHaveBeenCalledOnce();
});

test('shows the normal package save command when no cancellable job exists', () => {
  renderToolbar(false);
  expect(screen.getByRole('button', { name: '保存完整工程包' })).toHaveProperty('disabled', false);
  expect(screen.queryByRole('button', { name: '取消保存完整工程包' })).toBeNull();
});
