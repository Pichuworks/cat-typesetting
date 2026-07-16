import type { LayoutDiagnostic } from '@/domain/layout';
import type { ProjectDocument } from '@/domain/project';
import { getItemsOutsideImpositionIds } from '@/geometry/boxes';
import { buildRenderPlan, RenderPlanBuildError } from './render-plan';

export interface ProjectFeasibilitySummary {
  geometricFit: boolean;
  processingFit: boolean;
  outsideImpositionItemIds: readonly string[];
  diagnostics: readonly LayoutDiagnostic[];
}

/** Current document feasibility for persistent editor status surfaces. */
export const evaluateProjectFeasibility = (project: ProjectDocument): ProjectFeasibilitySummary => {
  const outsideImpositionItemIds = getItemsOutsideImpositionIds(project);
  try {
    const plan = buildRenderPlan(project);
    return {
      geometricFit: outsideImpositionItemIds.length === 0,
      processingFit: plan.processingFit,
      outsideImpositionItemIds,
      diagnostics: plan.diagnostics,
    };
  } catch (error) {
    return {
      geometricFit: outsideImpositionItemIds.length === 0,
      processingFit: false,
      outsideImpositionItemIds,
      diagnostics:
        error instanceof RenderPlanBuildError
          ? error.diagnostics
          : [
              {
                severity: 'error',
                code: 'PROJECT_FEASIBILITY_FAILED',
                message: error instanceof Error ? error.message : String(error),
              },
            ],
    };
  }
};
