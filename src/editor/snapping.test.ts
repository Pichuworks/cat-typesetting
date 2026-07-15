import { expect, test } from 'vitest';
import { snapPointToCandidates } from './snapping';

test('converts a fixed screen snap tolerance to millimetres at the active zoom', () => {
  const result = snapPointToCandidates({
    pointMm: { x: 49, y: 75.8 },
    xCandidatesMm: [0, 50, 100],
    yCandidatesMm: [0, 74, 76, 148],
    toleranceCssPx: 5,
    cssPxPerMm: 4,
  });
  expect(result).toEqual({
    pointMm: { x: 50, y: 76 },
    snappedX: 50,
    snappedY: 76,
  });
});

test('leaves an axis unchanged when every candidate is outside tolerance', () => {
  const result = snapPointToCandidates({
    pointMm: { x: 10, y: 20 },
    xCandidatesMm: [30],
    yCandidatesMm: [],
    toleranceCssPx: 6,
    cssPxPerMm: 2,
  });
  expect(result.pointMm).toEqual({ x: 10, y: 20 });
  expect(result.snappedX).toBeUndefined();
});
