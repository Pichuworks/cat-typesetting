import { expect, test } from 'vitest';
import {
  replaceExportFormat,
  replaceExportRange,
  replacePrintProfile,
} from '@/app/commands/project-commands';
import { evaluateOutputRecipeConsistency } from './recipe-consistency';
import { makeProject } from '../tests/builders';

test('accepts every Printable Box raster adapter and rejects range or PDF overrides', () => {
  const project = makeProject();
  for (const format of ['jpeg', 'png', 'tiff'] as const) {
    const candidate = replaceExportFormat(project, format);
    expect(evaluateOutputRecipeConsistency(candidate.printProfile, candidate.export).matches).toBe(
      true,
    );
  }
  const paperRaster = replaceExportRange(project, 'paper-box');
  expect(
    evaluateOutputRecipeConsistency(paperRaster.printProfile, paperRaster.export).matches,
  ).toBe(false);
  const printablePdf = replaceExportFormat(project, 'pdf');
  expect(
    evaluateOutputRecipeConsistency(printablePdf.printProfile, printablePdf.export).matches,
  ).toBe(false);
});

test('requires PDF and Paper Box for a full-sheet PDF recipe', () => {
  const project = makeProject();
  const applied = replacePrintProfile(project, {
    ...project.printProfile,
    outputRecipe: { canvas: 'full-sheet-pdf', downstreamScaling: 'actual-size' },
  });
  expect(evaluateOutputRecipeConsistency(applied.printProfile, applied.export)).toMatchObject({
    matches: true,
    expected: { range: 'paper-box', formats: ['pdf'] },
  });
  const overridden = replaceExportRange(applied, 'printable-box');
  expect(evaluateOutputRecipeConsistency(overridden.printProfile, overridden.export).matches).toBe(
    false,
  );
});
