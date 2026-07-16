import { expect, test } from 'vitest';
import type { ProductItem } from '@/domain/project';
import { getImpositionBoxMm } from '@/geometry/boxes';
import { makeProject } from '../../tests/builders';
import {
  alignProjectItems,
  centerProjectItemsInImposition,
  distributeProjectItems,
} from './project-commands';

const arrangeProject = () => {
  const project = makeProject();
  const base = project.items[0]!;
  const item = (id: string, x: number, y: number, width: number, height: number): ProductItem => {
    const trimBoxMm = { x, y, width, height };
    return {
      ...base,
      id,
      name: id,
      trimBoxMm,
      placement: base.placement && { ...base.placement, frameMm: { ...trimBoxMm } },
    };
  };
  project.items = [
    item('item-1', 10, 20, 20, 30),
    item('item-2', 40, 35, 10, 20),
    item('item-3', 70, 10, 30, 10),
  ];
  return project;
};

test('aligns selected Trim Boxes and image frames without changing dimensions', () => {
  const project = arrangeProject();
  const aligned = alignProjectItems(
    project,
    project.items.map((item) => item.id),
    'left',
  );

  expect(aligned.items.map((item) => item.trimBoxMm.x)).toEqual([10, 10, 10]);
  expect(aligned.items.map((item) => item.trimBoxMm.width)).toEqual([20, 10, 30]);
  expect(aligned.items.map((item) => item.placement?.frameMm)).toEqual(
    aligned.items.map((item) => item.trimBoxMm),
  );
  expect(project.items.map((item) => item.trimBoxMm.x)).toEqual([10, 40, 70]);
});

test('distributes three selected products with equal trim gaps', () => {
  const project = arrangeProject();
  const distributed = distributeProjectItems(
    project,
    project.items.map((item) => item.id),
    'horizontal',
  );

  expect(distributed.items.map((item) => item.trimBoxMm.x)).toEqual([10, 45, 70]);
});

test('centres a selection as one group in the Imposition Box and keeps image frames synchronized', () => {
  const project = arrangeProject();
  const centered = centerProjectItemsInImposition(project, ['item-1', 'item-2'], 'horizontal');
  const imposition = getImpositionBoxMm(project);
  const first = centered.items[0]!;
  const second = centered.items[1]!;
  const groupLeft = Math.min(first.trimBoxMm.x, second.trimBoxMm.x);
  const groupRight = Math.max(
    first.trimBoxMm.x + first.trimBoxMm.width,
    second.trimBoxMm.x + second.trimBoxMm.width,
  );

  expect((groupLeft + groupRight) / 2).toBeCloseTo(imposition.x + imposition.width / 2);
  expect(second.trimBoxMm.x - first.trimBoxMm.x).toBe(30);
  expect(first.placement?.frameMm).toEqual(first.trimBoxMm);
  expect(second.placement?.frameMm).toEqual(second.trimBoxMm);
  expect(centered.items[2]).toEqual(project.items[2]);
});

test('keeps the complete arrangement unchanged when any selected product is locked', () => {
  const project = arrangeProject();
  project.items[1] = { ...project.items[1]!, locked: true };
  expect(
    alignProjectItems(
      project,
      project.items.map((item) => item.id),
      'top',
    ),
  ).toBe(project);
  expect(
    distributeProjectItems(
      project,
      project.items.map((item) => item.id),
      'vertical',
    ),
  ).toBe(project);
  expect(centerProjectItemsInImposition(project, ['item-1', 'item-2'], 'vertical')).toBe(project);
});
