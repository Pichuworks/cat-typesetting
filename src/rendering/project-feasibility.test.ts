import { expect, test } from 'vitest';
import { makeProject } from '../tests/builders';
import { evaluateProjectFeasibility } from './project-feasibility';

test('separates geometric fit from later processing failures', () => {
  const project = makeProject();
  project.cropMarks.enabled = false;
  expect(evaluateProjectFeasibility(project)).toMatchObject({
    geometricFit: true,
    processingFit: true,
    outsideImpositionItemIds: [],
  });

  project.items[0]!.placement = {
    ...project.items[0]!.placement!,
    bleedMode: 'trim-only',
  };
  expect(evaluateProjectFeasibility(project)).toMatchObject({
    geometricFit: true,
    processingFit: false,
  });
});

test('reports geometry outside the project Imposition Box', () => {
  const project = makeProject();
  project.cropMarks.enabled = false;
  project.printProfile.userSafetyInsetsMm = { top: 5, right: 5, bottom: 5, left: 5 };
  const result = evaluateProjectFeasibility(project);
  expect(result.geometricFit).toBe(false);
  expect(result.processingFit).toBe(false);
  expect(result.outsideImpositionItemIds).toEqual(['item-1']);
});
