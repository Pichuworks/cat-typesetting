import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createDefaultProject } from '@/app/default-project';
import type { NormalizedCrop, ProductItem } from '@/domain/project';
import { makeProject } from '../tests/builders';
import { EditorCanvas, type EditorCanvasProps } from './EditorCanvas';
import { ASSET_DRAG_MIME } from './asset-drag';

const callbacks = () => ({
  onSelect: vi.fn(),
  onGuideSelect: vi.fn(),
  onBeginMove: vi.fn(),
  onMove: vi.fn(),
  onCommitMove: vi.fn(),
  onCancelMove: vi.fn(),
  onBeginResize: vi.fn(),
  onResize: vi.fn<(itemId: string, rect: ProductItem['trimBoxMm']) => void>(),
  onCommitResize: vi.fn(),
  onCancelResize: vi.fn(),
  onBeginGuideMove: vi.fn(),
  onMoveGuide: vi.fn(),
  onCommitGuideMove: vi.fn(),
  onCancelGuideMove: vi.fn(),
  onDeleteGuide: vi.fn(),
  onImageEditItemChange: vi.fn(),
  onBeginImageMove: vi.fn(),
  onMoveImage: vi.fn(),
  onCommitImageMove: vi.fn(),
  onCancelImageMove: vi.fn(),
  onBeginImageCrop: vi.fn(),
  onChangeImageCrop: vi.fn(),
  onCommitImageCrop: vi.fn(),
  onCancelImageCrop: vi.fn(),
  onAssignAsset: vi.fn(),
  onDelete: vi.fn(),
  onDuplicate: vi.fn<(itemIds: readonly string[]) => readonly string[]>(() => []),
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
      snapEnabled={false}
      nudgeStepMm={0.1}
      imageEditItemId={undefined}
      layers={{
        printable: true,
        quality: true,
        imposition: true,
        trim: true,
        bleed: true,
        safe: true,
        marks: true,
        guides: true,
      }}
      selectedItemIds={[project.items[0]!.id]}
      selectedGuideId={undefined}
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

test('uses the configured nudge step and a tenfold Shift step', () => {
  const { project, handlers } = renderCanvas({ nudgeStepMm: 0.25 });
  const canvas = screen.getByRole('application', { name: '拼版画布' });
  fireEvent.keyDown(canvas, { key: 'ArrowLeft' });
  fireEvent.keyDown(canvas, { key: 'ArrowUp', shiftKey: true });
  expect(handlers.onMove).toHaveBeenNthCalledWith(1, [project.items[0]!.id], -0.25, 0);
  expect(handlers.onMove).toHaveBeenNthCalledWith(2, [project.items[0]!.id], 0, -2.5);
});

test('duplicates selected products with the platform command and selects the copies', () => {
  const { project, handlers } = renderCanvas();
  handlers.onDuplicate.mockReturnValue(['copy-1']);
  const canvas = screen.getByRole('application', { name: '拼版画布' });
  fireEvent.keyDown(canvas, { key: 'd', ctrlKey: true });
  expect(handlers.onDuplicate).toHaveBeenCalledWith([project.items[0]!.id]);
  expect(handlers.onSelect).toHaveBeenCalledWith(['copy-1']);
});

test('highlights an item and assigns the application asset drop payload', () => {
  const { project, handlers } = renderCanvas();
  const product = screen.getByTestId(`product-${project.items[0]!.id}`);
  const transfer = {
    effectAllowed: 'copy',
    dropEffect: 'none',
    types: [ASSET_DRAG_MIME],
    getData: (type: string) => (type === ASSET_DRAG_MIME ? 'asset-2' : ''),
  };

  fireEvent.dragEnter(product, { dataTransfer: transfer });
  expect(product.getAttribute('data-asset-drop-target')).toBe('true');
  expect(transfer.dropEffect).toBe('copy');
  fireEvent.drop(product, { dataTransfer: transfer });
  expect(handlers.onAssignAsset).toHaveBeenCalledWith(project.items[0]!.id, 'asset-2');
  expect(product.getAttribute('data-asset-drop-target')).toBe('false');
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

test('selects a locked product for inspection without starting a move', () => {
  const project = createDefaultProject();
  project.items[0] = { ...project.items[0]!, locked: true };
  const { handlers } = renderCanvas({ project, selectedItemIds: [] });
  fireEvent.pointerDown(screen.getByTestId(`product-${project.items[0].id}`), {
    pointerId: 13,
    clientX: 55,
    clientY: 74.5,
  });
  expect(handlers.onSelect).toHaveBeenCalledWith([project.items[0].id]);
  expect(handlers.onBeginMove).not.toHaveBeenCalled();
});

test('enters image-content mode when pointer capture redirects the double click to the canvas', () => {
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
  const project = makeProject();
  const item = project.items[0]!;
  const { handlers } = renderCanvas({ project, selectedItemIds: [item.id] });
  const product = screen.getByTestId(`product-${item.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });
  fireEvent.pointerDown(product, {
    pointerId: 15,
    clientX: 55,
    clientY: 74.5,
  });
  fireEvent.pointerUp(canvas, { pointerId: 15 });
  handlers.onSelect.mockClear();
  handlers.onImageEditItemChange.mockClear();
  handlers.onBeginMove.mockClear();
  fireEvent.doubleClick(canvas);
  expect(handlers.onSelect).toHaveBeenCalledWith([item.id]);
  expect(handlers.onImageEditItemChange).toHaveBeenCalledWith(item.id);
  expect(handlers.onBeginMove).not.toHaveBeenCalled();
});

test('drags image content in one transaction without moving the product', () => {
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
  const project = makeProject();
  const item = project.items[0]!;
  const { handlers } = renderCanvas({
    project,
    selectedItemIds: [item.id],
    imageEditItemId: item.id,
  });
  const product = screen.getByTestId(`product-${item.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });
  expect(screen.getByTestId(`image-edit-overlay-${item.id}`)).toBeTruthy();
  expect(screen.queryByTestId(`resize-handles-${item.id}`)).toBeNull();

  fireEvent.pointerDown(product, { pointerId: 14, clientX: 55, clientY: 74.5 });
  fireEvent.pointerMove(canvas, { pointerId: 14, clientX: 65, clientY: 79.5 });
  fireEvent.pointerUp(canvas, { pointerId: 14 });

  expect(handlers.onBeginImageMove).toHaveBeenCalledOnce();
  expect(handlers.onMoveImage).toHaveBeenCalledWith(item.id, 10, 5);
  expect(handlers.onCommitImageMove).toHaveBeenCalledOnce();
  expect(handlers.onBeginMove).not.toHaveBeenCalled();
  expect(handlers.onMove).not.toHaveBeenCalled();
});

test('resizes the normalized crop window in one image-crop transaction', () => {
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
  const project = makeProject();
  const item = project.items[0]!;
  const { handlers } = renderCanvas({
    project,
    selectedItemIds: [item.id],
    imageEditItemId: item.id,
  });
  const handle = screen.getByTestId(`crop-resize-handle-south-east-${item.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(handle, { pointerId: 18, clientX: 109.33, clientY: 158 });
  fireEvent.pointerMove(canvas, { pointerId: 18, clientX: 90, clientY: 130 });
  fireEvent.pointerUp(canvas, { pointerId: 18 });

  expect(handlers.onBeginImageCrop).toHaveBeenCalledOnce();
  expect(handlers.onChangeImageCrop).toHaveBeenCalledOnce();
  expect(handlers.onChangeImageCrop.mock.calls[0]?.[0]).toBe(item.id);
  const changedCrop = handlers.onChangeImageCrop.mock.calls[0]?.[1] as NormalizedCrop | undefined;
  expect(changedCrop).toMatchObject({ x: 0, y: 0 });
  expect(changedCrop?.width).toBeLessThan(1);
  expect(changedCrop?.height).toBeLessThan(1);
  expect(handlers.onCommitImageCrop).toHaveBeenCalledOnce();
  expect(handlers.onBeginImageMove).not.toHaveBeenCalled();
});

test('moves the normalized crop window in one image-crop transaction', () => {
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
  const project = makeProject();
  const item = project.items[0]!;
  item.placement = {
    ...item.placement!,
    crop: { x: 0.2, y: 0.2, width: 0.5, height: 0.5 },
  };
  const { handlers } = renderCanvas({
    project,
    selectedItemIds: [item.id],
    imageEditItemId: item.id,
  });
  const target = screen.getByTestId(`crop-move-target-${item.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(target, { pointerId: 19, clientX: 50, clientY: 70 });
  fireEvent.pointerMove(canvas, { pointerId: 19, clientX: 60, clientY: 80 });
  fireEvent.pointerUp(canvas, { pointerId: 19 });

  expect(handlers.onBeginImageCrop).toHaveBeenCalledOnce();
  const changedCrop = handlers.onChangeImageCrop.mock.calls[0]?.[1] as NormalizedCrop | undefined;
  expect(changedCrop?.x).toBeGreaterThan(0.2);
  expect(changedCrop?.y).toBeGreaterThan(0.2);
  expect(changedCrop?.width).toBe(0.5);
  expect(changedCrop?.height).toBe(0.5);
  expect(handlers.onCommitImageCrop).toHaveBeenCalledOnce();
  expect(handlers.onBeginImageMove).not.toHaveBeenCalled();
});

test('snaps a dragged Trim edge to Printable Box and clears the guide on commit', () => {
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
  const { project, handlers } = renderCanvas({ snapEnabled: true });
  const product = screen.getByTestId(`product-${project.items[0]!.id}`);
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(product, { pointerId: 12, clientX: 55, clientY: 74.5 });
  fireEvent.pointerMove(canvas, { pointerId: 12, clientX: 4, clientY: 74.5 });

  expect(handlers.onMove).toHaveBeenCalledWith([project.items[0]!.id], -52, 0);
  const guides = screen.getByTestId('snap-guides');
  expect(guides.querySelector('line[data-axis="x"]')?.getAttribute('x1')).toBe('3');
  fireEvent.pointerUp(canvas, { pointerId: 12 });
  expect(screen.queryByTestId('snap-guides')).toBeNull();
  expect(handlers.onCommitMove).toHaveBeenCalledOnce();
});

test('drags, nudges, and deletes a selected persistent guide', () => {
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
  const project = createDefaultProject();
  project.guidesMm = [{ id: 'guide-1', axis: 'vertical', positionMm: 40, locked: false }];
  const { handlers } = renderCanvas({
    project,
    selectedItemIds: [],
    selectedGuideId: 'guide-1',
  });
  const guide = screen.getByRole('button', { name: '垂直辅助线 40.00 mm' });
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(guide, { pointerId: 31, clientX: 40, clientY: 50 });
  fireEvent.pointerMove(canvas, { pointerId: 31, clientX: 50, clientY: 50 });
  fireEvent.pointerUp(canvas, { pointerId: 31 });
  expect(handlers.onBeginGuideMove).toHaveBeenCalledOnce();
  expect(handlers.onMoveGuide).toHaveBeenCalledWith('guide-1', 50);
  expect(handlers.onCommitGuideMove).toHaveBeenCalledOnce();

  fireEvent.keyDown(canvas, { key: 'ArrowRight' });
  expect(handlers.onMoveGuide).toHaveBeenLastCalledWith('guide-1', 40.1);
  fireEvent.keyDown(canvas, { key: 'Delete' });
  expect(handlers.onDeleteGuide).toHaveBeenCalledWith('guide-1');
  expect(handlers.onGuideSelect).toHaveBeenLastCalledWith(undefined);
});

test('selects but does not mutate a locked persistent guide', () => {
  const project = createDefaultProject();
  project.guidesMm = [{ id: 'guide-locked', axis: 'horizontal', positionMm: 80, locked: true }];
  const { handlers } = renderCanvas({
    project,
    selectedItemIds: [],
    selectedGuideId: 'guide-locked',
  });
  const guide = screen.getByRole('button', { name: '水平辅助线 80.00 mm' });
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(guide, { pointerId: 32, clientX: 30, clientY: 80 });
  expect(handlers.onGuideSelect).toHaveBeenCalledWith('guide-locked');
  expect(handlers.onBeginGuideMove).not.toHaveBeenCalled();
  fireEvent.keyDown(canvas, { key: 'ArrowDown' });
  fireEvent.keyDown(canvas, { key: 'Delete' });
  expect(handlers.onMoveGuide).not.toHaveBeenCalled();
  expect(handlers.onDeleteGuide).not.toHaveBeenCalled();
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

test('selects every Trim Box intersected by a Paper-space marquee', () => {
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
  const project = createDefaultProject();
  const first = project.items[0]!;
  const second = {
    ...first,
    id: crypto.randomUUID(),
    trimBoxMm: { x: 180, y: 260, width: 20, height: 20 },
  };
  project.items = [first, second];
  const { handlers } = renderCanvas({ project, selectedItemIds: [] });
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(canvas, { pointerId: 10, button: 0, clientX: 40, clientY: 60 });
  fireEvent.pointerMove(canvas, { pointerId: 10, clientX: 165, clientY: 230 });

  expect(screen.getByTestId('marquee-selection')).toBeTruthy();
  expect(handlers.onSelect).toHaveBeenLastCalledWith([first.id]);
  fireEvent.pointerUp(canvas, { pointerId: 10 });
  expect(screen.queryByTestId('marquee-selection')).toBeNull();
  expect(handlers.onBeginMove).not.toHaveBeenCalled();
});

test('adds marquee matches with Shift and restores the original selection on Escape', () => {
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
  const project = createDefaultProject();
  const first = project.items[0]!;
  const second = {
    ...first,
    id: crypto.randomUUID(),
    trimBoxMm: { x: 180, y: 260, width: 20, height: 20 },
  };
  project.items = [first, second];
  const { handlers } = renderCanvas({ project, selectedItemIds: [second.id] });
  const canvas = screen.getByRole('application', { name: '拼版画布' });

  fireEvent.pointerDown(canvas, {
    pointerId: 11,
    button: 0,
    shiftKey: true,
    clientX: 40,
    clientY: 60,
  });
  fireEvent.pointerMove(canvas, { pointerId: 11, clientX: 165, clientY: 230 });
  expect(handlers.onSelect).toHaveBeenLastCalledWith([second.id, first.id]);

  fireEvent.keyDown(canvas, { key: 'Escape' });
  expect(handlers.onSelect).toHaveBeenLastCalledWith([second.id]);
  expect(screen.queryByTestId('marquee-selection')).toBeNull();
});
