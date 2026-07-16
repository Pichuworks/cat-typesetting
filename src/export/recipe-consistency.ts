import type { ExportSpec } from '@/domain/export';
import type { PrintConditionProfile } from '@/domain/print-profile';

export interface OutputRecipeExpectation {
  range: ExportSpec['range'];
  formats: readonly ExportSpec['format'][];
}

export interface OutputRecipeConsistency {
  matches: boolean;
  actualFormat: ExportSpec['format'];
  actualRange: ExportSpec['range'];
  expected: OutputRecipeExpectation;
}

const PRINTABLE_RASTER_FORMATS = ['jpeg', 'png', 'tiff'] as const;

/** Compare a user-overridable export selection with the active print-profile recipe. */
export function evaluateOutputRecipeConsistency(
  profile: PrintConditionProfile,
  exportSpec: ExportSpec,
): OutputRecipeConsistency {
  const expected: OutputRecipeExpectation =
    profile.outputRecipe.canvas === 'full-sheet-pdf'
      ? { range: 'paper-box', formats: ['pdf'] }
      : { range: 'printable-box', formats: PRINTABLE_RASTER_FORMATS };
  return {
    matches: expected.range === exportSpec.range && expected.formats.includes(exportSpec.format),
    actualFormat: exportSpec.format,
    actualRange: exportSpec.range,
    expected,
  };
}
