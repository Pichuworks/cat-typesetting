import { expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
import {
  createProjectSnapCandidates,
  snapPointToCandidates,
  snapRectTranslation,
} from './snapping';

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

test('collects unique page, printable, imposition, and other-product axes', () => {
  const project = makeProject();
  project.guidesMm = [
    { id: 'guide-x', axis: 'vertical', positionMm: 42.25, locked: false },
    { id: 'guide-y', axis: 'horizontal', positionMm: 86.5, locked: true },
  ];
  project.items.push({
    ...project.items[0]!,
    id: 'item-2',
    trimBoxMm: { x: 10, y: 20, width: 40, height: 60 },
  });
  const candidates = createProjectSnapCandidates(project, ['item-1']);
  expect(candidates.xCandidatesMm).toEqual(
    expect.arrayContaining([0, 3, 10, 30, 42.25, 50, 105, 207, 210]),
  );
  expect(candidates.yCandidatesMm).toEqual(
    expect.arrayContaining([0, 3, 20, 50, 80, 86.5, 148.5, 294, 297]),
  );
  expect(candidates.xCandidatesMm).toEqual([...new Set(candidates.xCandidatesMm)]);
});

test('snaps a rigid multi-rect selection by its nearest edge or centre', () => {
  const result = snapRectTranslation({
    rectsMm: [
      { x: 20, y: 30, width: 40, height: 50 },
      { x: 65, y: 30, width: 20, height: 50 },
    ],
    translationMm: { x: 13.5, y: 18.8 },
    xCandidatesMm: [0, 100, 150],
    yCandidatesMm: [0, 50, 100],
    toleranceCssPx: 6,
    cssPxPerMm: 4,
  });
  expect(result.translationMm.x).toBeCloseTo(15, 10);
  expect(result.translationMm.y).toBeCloseTo(20, 10);
  expect(result.guides).toEqual([
    { axis: 'x', positionMm: 100 },
    { axis: 'y', positionMm: 50 },
  ]);
});

test('uses total pointer translation so a snapped selection can leave the tolerance', () => {
  const near = snapRectTranslation({
    rectsMm: [{ x: 20, y: 20, width: 10, height: 10 }],
    translationMm: { x: 1, y: 0 },
    xCandidatesMm: [20],
    yCandidatesMm: [],
    toleranceCssPx: 6,
    cssPxPerMm: 2,
  });
  const beyond = snapRectTranslation({
    rectsMm: [{ x: 20, y: 20, width: 10, height: 10 }],
    translationMm: { x: 4, y: 0 },
    xCandidatesMm: [20],
    yCandidatesMm: [],
    toleranceCssPx: 6,
    cssPxPerMm: 2,
  });
  expect(near.translationMm.x).toBe(0);
  expect(beyond.translationMm.x).toBe(4);
});
