import { useState } from 'react';
import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import {
  effectiveFixedProductGapMm,
  isProductSpacingConfigurationValid,
  type FixedProductCreationSpec,
  type OptimizedFixedLayoutMode,
} from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';
import {
  applyCropMarkLayoutReservation,
  applyCropMarkProcessing,
  resolveCropMarkLayoutBounds,
} from '@/crop-marks';
import type { LayoutResult } from '@/domain/layout';
import type { ProjectDocument } from '@/domain/project';
import { getImpositionBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { layoutFixedSize, layoutMaximumQuantity, layoutMaximumSize } from '@/layout';
import type { FixedImpositionMode, ImpositionWorkflowSpec } from './ProductCreator';

export interface LayoutPanelProps {
  mode: FixedImpositionMode;
  project: ProjectDocument;
  spec: ImpositionWorkflowSpec;
  onApply: (result: LayoutResult, spec: FixedProductCreationSpec) => void;
  onCreateOptimized: (
    spec: FixedProductCreationSpec,
    result: LayoutResult,
    mode: OptimizedFixedLayoutMode,
  ) => void;
}

export interface ResolvedLayoutSpec {
  trimWidthMm?: number;
  trimHeightMm?: number;
  quantity: number;
}

const processCropMarks = (
  project: ProjectDocument,
  spec: ImpositionWorkflowSpec,
  geometric: LayoutResult,
) =>
  applyCropMarkProcessing(
    geometric,
    getPrintableBoxMm(project.printProfile),
    { top: spec.bleedMm, right: spec.bleedMm, bottom: spec.bleedMm, left: spec.bleedMm },
    project.cropMarks,
  ).layout;

export function LayoutPanel({ mode, project, spec, onApply, onCreateOptimized }: LayoutPanelProps) {
  const [result, setResult] = useState<LayoutResult>();
  const [resolved, setResolved] = useState<ResolvedLayoutSpec>();
  const [localError, setLocalError] = useState<string>();
  const fixedDimensionsValid =
    spec.trimWidthMm > 0 &&
    spec.trimHeightMm > 0 &&
    spec.safeMm * 2 <= spec.trimWidthMm &&
    spec.safeMm * 2 <= spec.trimHeightMm;
  const valid =
    Number.isInteger(spec.quantity) &&
    spec.quantity > 0 &&
    spec.gapMm >= 0 &&
    spec.bleedMm >= 0 &&
    spec.safeMm >= 0 &&
    isProductSpacingConfigurationValid(spec) &&
    (mode === 'fixed-quantity-maximum-size' ? spec.aspectRatio > 0 : fixedDimensionsValid);
  const effectiveGapMm = isProductSpacingConfigurationValid(spec)
    ? effectiveFixedProductGapMm(spec)
    : spec.gapMm;

  const applyOptimized = (
    optimizedSpec: FixedProductCreationSpec,
    geometric: LayoutResult,
    optimizedMode: OptimizedFixedLayoutMode,
  ) => {
    const processed = processCropMarks(project, spec, geometric);
    setResult(processed);
    setResolved({
      trimWidthMm: optimizedSpec.trimWidthMm,
      trimHeightMm: optimizedSpec.trimHeightMm,
      quantity: optimizedSpec.quantity,
    });
    if (processed.geometricFit) onCreateOptimized(optimizedSpec, processed, optimizedMode);
  };

  const runLayout = () => {
    setLocalError(undefined);
    const reservation = resolveCropMarkLayoutBounds(
      getPrintableBoxMm(project.printProfile),
      getImpositionBoxMm(project),
      { top: spec.bleedMm, right: spec.bleedMm, bottom: spec.bleedMm, left: spec.bleedMm },
      project.cropMarks,
    );
    const boundsMm = reservation.boundsMm;
    const reserve = (layout: LayoutResult) => applyCropMarkLayoutReservation(layout, reservation);
    if (mode === 'fixed-size-fixed-quantity') {
      if (project.items.length !== spec.quantity) {
        setLocalError(strings.imposition.createFirst);
        setResult(undefined);
        setResolved(undefined);
        return;
      }
      const geometric = reserve(
        layoutFixedSize({
          boundsMm,
          trimWidthMm: spec.trimWidthMm,
          trimHeightMm: spec.trimHeightMm,
          quantity: spec.quantity,
          gapMm: effectiveGapMm,
          allowRotation: spec.allowRotation,
          allowScaleDown: spec.allowScaleDown,
          itemIds: project.items.map((item) => item.id),
        }),
      );
      const processed = processCropMarks(project, spec, geometric);
      setResult(processed);
      setResolved({
        trimWidthMm: spec.trimWidthMm,
        trimHeightMm: spec.trimHeightMm,
        quantity: spec.quantity,
      });
      if (processed.geometricFit) onApply(processed, spec);
      return;
    }

    if (mode === 'fixed-size-maximum-quantity') {
      const geometric = reserve(
        layoutMaximumQuantity({
          boundsMm,
          trimWidthMm: spec.trimWidthMm,
          trimHeightMm: spec.trimHeightMm,
          gapMm: effectiveGapMm,
          allowRotation: spec.allowRotation,
        }),
      );
      if (!geometric.geometricFit) {
        setResult(geometric);
        setResolved(undefined);
        return;
      }
      applyOptimized(
        { ...spec, quantity: geometric.placements.length, allowScaleDown: false },
        geometric,
        mode,
      );
      return;
    }

    const maximumResult = layoutMaximumSize({
      boundsMm,
      quantity: spec.quantity,
      aspectRatio: spec.aspectRatio,
      gapMm: effectiveGapMm,
      allowRotation: spec.allowRotation,
    });
    const maximum = {
      ...maximumResult,
      layout: reserve(maximumResult.layout),
    };
    if (!maximum.layout.geometricFit) {
      setResult(maximum.layout);
      setResolved(undefined);
      return;
    }
    if (spec.safeMm * 2 > maximum.trimWidthMm || spec.safeMm * 2 > maximum.trimHeightMm) {
      setLocalError(strings.imposition.safeExceedsMaximumSize);
      setResult(maximum.layout);
      setResolved({
        trimWidthMm: maximum.trimWidthMm,
        trimHeightMm: maximum.trimHeightMm,
        quantity: spec.quantity,
      });
      return;
    }
    applyOptimized(
      {
        ...spec,
        trimWidthMm: maximum.trimWidthMm,
        trimHeightMm: maximum.trimHeightMm,
        allowScaleDown: false,
      },
      maximum.layout,
      mode,
    );
  };

  return (
    <section className="imposition-section" aria-labelledby="layout-panel-title">
      <div className="imposition-section-heading">
        <h3 id="layout-panel-title">{strings.imposition.layoutSection}</h3>
        <span>{strings.imposition.currentProducts(project.items.length)}</span>
      </div>
      <button
        className="primary-workflow-button"
        type="button"
        disabled={!valid}
        onClick={runLayout}
      >
        {mode === 'fixed-size-fixed-quantity'
          ? strings.imposition.runLayout
          : strings.imposition.calculateAndApply}
      </button>
      {effectiveGapMm > spec.gapMm && (
        <p className="workflow-diagnostic">
          <Info size={14} />
          {(spec.spacingStrategy === 'independent-channel'
            ? strings.imposition.channelGapAdjusted
            : strings.imposition.bleedGapAdjusted)(
            spec.gapMm.toFixed(2),
            effectiveGapMm.toFixed(2),
          )}
        </p>
      )}
      {localError !== undefined && (
        <p className="workflow-diagnostic workflow-diagnostic--error">
          <TriangleAlert size={15} />
          {localError}
        </p>
      )}
      {result !== undefined && <LayoutSummary result={result} resolved={resolved} />}
    </section>
  );
}

export function LayoutSummary({
  result,
  resolved,
}: {
  result: LayoutResult;
  resolved: ResolvedLayoutSpec | undefined;
}) {
  return (
    <div className="layout-summary" aria-live="polite">
      <div className="layout-fit-grid">
        <span data-fit={result.geometricFit}>
          {result.geometricFit ? <CheckCircle2 size={14} /> : <TriangleAlert size={14} />}
          {result.geometricFit ? strings.imposition.geometricFit : strings.imposition.geometricFail}
        </span>
        <span data-fit={result.processingFit}>
          {result.processingFit ? <CheckCircle2 size={14} /> : <TriangleAlert size={14} />}
          {result.processingFit
            ? strings.imposition.processingFit
            : strings.imposition.processingFail}
        </span>
      </div>
      <dl className="layout-metrics">
        <div>
          <dt>{strings.imposition.utilization}</dt>
          <dd>{(result.utilization * 100).toFixed(1)}%</dd>
        </div>
        {resolved !== undefined && (
          <>
            <div>
              <dt>{strings.imposition.resultQuantity}</dt>
              <dd>{resolved.quantity}</dd>
            </div>
            {resolved.trimWidthMm !== undefined && resolved.trimHeightMm !== undefined && (
              <>
                <div>
                  <dt>
                    {result.scaleApplied < 1
                      ? strings.imposition.requestedTrimSize
                      : strings.imposition.resultTrimSize}
                  </dt>
                  <dd>{`${resolved.trimWidthMm.toFixed(2)} × ${resolved.trimHeightMm.toFixed(2)} mm`}</dd>
                </div>
                {result.scaleApplied < 1 && (
                  <>
                    <div>
                      <dt>{strings.imposition.scaleApplied}</dt>
                      <dd>{`${(result.scaleApplied * 100).toFixed(2)}%`}</dd>
                    </div>
                    <div>
                      <dt>{strings.imposition.actualTrimSize}</dt>
                      <dd>{`${(resolved.trimWidthMm * result.scaleApplied).toFixed(2)} × ${(resolved.trimHeightMm * result.scaleApplied).toFixed(2)} mm`}</dd>
                    </div>
                  </>
                )}
              </>
            )}
          </>
        )}
      </dl>
      <div className="layout-diagnostics">
        {result.diagnostics.length === 0 ? (
          <p>
            <Info size={14} />
            {strings.imposition.noDiagnostics}
          </p>
        ) : (
          result.diagnostics.map((diagnostic, index) => (
            <p
              className={`workflow-diagnostic workflow-diagnostic--${diagnostic.severity}`}
              key={`${diagnostic.code}-${index}`}
            >
              {diagnostic.severity === 'error' ? <TriangleAlert size={14} /> : <Info size={14} />}
              {diagnostic.message}
            </p>
          ))
        )}
      </div>
    </div>
  );
}
