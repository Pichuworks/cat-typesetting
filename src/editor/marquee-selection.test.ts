import { describe, expect, test } from 'vitest';
import { createDefaultProject } from '@/app/default-project';
import { appendSelection, itemIdsInMarquee, marqueeRectFromPoints } from './marquee-selection';

describe('marquee selection geometry', () => {
  test('normalizes a reverse drag in Paper-space millimetres', () => {
    expect(marqueeRectFromPoints({ x: 80, y: 70 }, { x: 20, y: 10 })).toEqual({
      x: 20,
      y: 10,
      width: 60,
      height: 60,
    });
  });

  test('selects intersecting Trim Boxes without requiring full containment', () => {
    const project = createDefaultProject();
    const first = project.items[0]!;
    const second = {
      ...first,
      id: crypto.randomUUID(),
      trimBoxMm: { x: 180, y: 260, width: 20, height: 20 },
    };
    expect(itemIdsInMarquee([first, second], { x: 150, y: 210, width: 20, height: 20 })).toEqual([
      first.id,
    ]);
    expect(itemIdsInMarquee([first, second], { x: 0, y: 0, width: 0, height: 40 })).toEqual([]);
  });

  test('appends matches without duplicating an existing selection', () => {
    expect(appendSelection(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
  });
});
