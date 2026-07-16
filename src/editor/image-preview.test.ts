import { expect, test } from 'vitest';
import { sourceToDestinationMatrix } from './image-preview';

const apply = (matrix: ReturnType<typeof sourceToDestinationMatrix>, x: number, y: number) => ({
  x: matrix.a * x + matrix.c * y + matrix.e,
  y: matrix.b * x + matrix.d * y + matrix.f,
});

test.each([
  [0, { x: 10, y: 20 }, { x: 110, y: 70 }],
  [90, { x: 110, y: 20 }, { x: 10, y: 70 }],
  [180, { x: 110, y: 70 }, { x: 10, y: 20 }],
  [270, { x: 10, y: 70 }, { x: 110, y: 20 }],
] as const)(
  'maps the cropped source corners through %s degree preview rotation',
  (rotation, a, b) => {
    const matrix = sourceToDestinationMatrix(
      { x: 100, y: 200, width: 400, height: 200 },
      { x: 10, y: 20, width: 100, height: 50 },
      rotation,
    );
    const first = apply(matrix, 100, 200);
    const second = apply(matrix, 500, 400);
    expect(first.x).toBeCloseTo(a.x, 10);
    expect(first.y).toBeCloseTo(a.y, 10);
    expect(second.x).toBeCloseTo(b.x, 10);
    expect(second.y).toBeCloseTo(b.y, 10);
  },
);
