import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createDefaultProject } from '@/app/default-project';
import type { ProductItem } from '@/domain/project';
import { EditorCanvas, type EditorCanvasProps } from './EditorCanvas';

const callbacks = () => ({
  onSelect: vi.fn(),
  onBeginMove: vi.fn(),
  onMove: vi.fn(),
  onCommitMove: vi.fn(),
  onCancelMove: vi.fn(),
  onBeginResize: vi.fn(),
  onResize: vi.fn<(itemId: string, rect: ProductItem['trimBoxMm']) => void>(),
  onCommitResize: vi.fn(),
  onCancelResize: vi.fn(),
  onDelete: vi.fn(),
  onUndo: vi.fn(),
  onRedo: vi.fn(),
});

const renderCanvas = (overrides: Partial<EditorCanvasProps> = {}) => {
  const project = createDefaultProject();
  const handlers = callbacks();
  render(
    <EditorCanvas
      project={project}
      zoom={1}
      layers={{ trim: true, bleed: true, safe: true, marks: true }}
      selectedItemIds={[project.items[0]!.id]}
      {...handlers}
      {...overrides}
    />,
  );
  return { project, handlers };
};

afterEach(() => vi.restoreAllMocks());

test('nudges selected products in physical keyboard steps', () => {
  const { project, handlers } = renderCanvas();
  const canvas = screen.getByRole('application', { name: '拼版画布' });
  fireEvent.keyDown(canvas, { key: 'ArrowRight' });
  fireEvent.keyDown(canvas, { key: 'ArrowDown', shiftKey: true });
  expect(handlers.onMove).toHaveBeenNthCalledWith(1, [project.items[0]!.id], 0.1, 0);
  expect(handlers.onMove).toHaveBeenNthCalledWith(2, [project.items[0]!.id], 0, 1);
});

test('coalesces pointer movement between one begin and commit callback', () => {
  vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 210,
    bottom: 297,
    width: 210,
    height: 297,
    toJSON: () => ({}),
  });
  const { project, handlers } = renderCanvas();
  const product = screen.getByTestId(`product-${project.items[0]!.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });
  fireEvent.pointerDown(product, { pointerId: 7, clientX: 55, clientY: 74.5 });
  fireEvent.pointerMove(canvas, { pointerId: 7, clientX: 65, clientY: 79.5 });
  fireEvent.pointerUp(canvas, { pointerId: 7 });
  expect(handlers.onBeginMove).toHaveBeenCalledOnce();
  expect(handlers.onMove).toHaveBeenCalledWith([project.items[0]!.id], 10, 5);
  expect(handlers.onCommitMove).toHaveBeenCalledOnce();
});

test('resizes a selected product from a corner in one aspect-locked transaction', () => {
  vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 210,
    bottom: 297,
    width: 210,
    height: 297,
    toJSON: () => ({}),
  });
  const { project, handlers } = renderCanvas();
  const item = project.items[0]!;
  const handle = screen.getByTestId(`resize-handle-south-east-${item.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(handle, {
    pointerId: 8,
    clientX: item.trimBoxMm.x + item.trimBoxMm.width,
    clientY: item.trimBoxMm.y + item.trimBoxMm.height,
  });
  fireEvent.pointerMove(canvas, {
    pointerId: 8,
    clientX: item.trimBoxMm.x + item.trimBoxMm.width + 20,
    clientY: item.trimBoxMm.y + item.trimBoxMm.height + 10,
  });
  fireEvent.pointerUp(canvas, { pointerId: 8 });

  expect(handlers.onBeginResize).toHaveBeenCalledOnce();
  expect(handlers.onResize).toHaveBeenCalledOnce();
  const resized = handlers.onResize.mock.calls[0]?.[1];
  expect(resized).toMatchObject({ x: item.trimBoxMm.x, y: item.trimBoxMm.y, width: 120 });
  expect(resized?.height).toBeCloseTo(177.6, 10);
  expect(handlers.onCommitResize).toHaveBeenCalledOnce();
  expect(handlers.onBeginMove).not.toHaveBeenCalled();
});

test('cancels an active resize transaction with Escape', () => {
  vi.spyOn(SVGSVGElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 210,
    bottom: 297,
    width: 210,
    height: 297,
    toJSON: () => ({}),
  });
  const { project, handlers } = renderCanvas();
  const item = project.items[0]!;
  const handle = screen.getByTestId(`resize-handle-north-west-${item.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });
  fireEvent.pointerDown(handle, {
    pointerId: 9,
    clientX: item.trimBoxMm.x,
    clientY: item.trimBoxMm.y,
  });
  fireEvent.keyDown(canvas, { key: 'Escape' });

  expect(handlers.onBeginResize).toHaveBeenCalledOnce();
  expect(handlers.onCancelResize).toHaveBeenCalledOnce();
  expect(handlers.onCommitResize).not.toHaveBeenCalled();
});
