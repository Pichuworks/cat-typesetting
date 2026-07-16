import { expect, test } from 'vitest';
import { makeProject } from '../../tests/builders';
import { duplicateProjectItems } from './project-commands';

test('duplicates a selection with one uniform millimetre offset and synchronized image frames', () => {
  const project = makeProject();
  const first = project.items[0]!;
  const second = {
    ...first,
    id: 'item-2',
    trimBoxMm: { ...first.trimBoxMm, x: first.trimBoxMm.x + 20 },
    placement: first.placement && {
      ...first.placement,
      frameMm: { ...first.placement.frameMm, x: first.placement.frameMm.x + 20 },
    },
  };
  project.items = [first, second];
  const ids = ['copy-1', 'copy-2'];
  const result = duplicateProjectItems(project, ['item-1', 'item-2'], () => ids.shift()!);

  expect(result.duplicatedItemIds).toEqual(['item-copy-1', 'item-copy-2']);
  expect(result.project.items).toHaveLength(4);
  const copies = result.project.items.slice(2);
  expect(copies.map((item) => item.trimBoxMm.x - project.items[0]!.trimBoxMm.x)).toEqual([5, 25]);
  expect(copies[0]!.trimBoxMm.y).toBe(first.trimBoxMm.y + 5);
  expect(copies[0]!.placement!.frameMm).toEqual(copies[0]!.trimBoxMm);
});

test('moves copies back from the paper edge and rejects a partially locked selection', () => {
  const project = makeProject();
  project.items[0] = {
    ...project.items[0]!,
    trimBoxMm: { x: 110, y: 149, width: 100, height: 148 },
  };
  const shifted = duplicateProjectItems(project, ['item-1'], () => 'edge');
  expect(shifted.project.items[1]!.trimBoxMm).toMatchObject({ x: 105, y: 144 });

  project.items[0] = { ...project.items[0], locked: true };
  const blocked = duplicateProjectItems(project, ['item-1'], () => 'blocked');
  expect(blocked).toEqual({ project, duplicatedItemIds: [] });
});
