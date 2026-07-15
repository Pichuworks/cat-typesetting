import { useState } from 'react';
import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import {
  effectiveFixedProductGapMm,
  type FixedProductCreationSpec,
} from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';
import { applySharedCropMarkProcessing } from '@/crop-marks';
import type { LayoutResult } from '@/domain/layout';
import type { ProjectDocument } from '@/domain/project';
import { getImpositionBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { layoutFixedSize } from '@/layout/fixed-size';

export interface LayoutPanelProps {
  project: ProjectDocument;
  spec: FixedProductCreationSpec;
  onApply: (result: LayoutResult) => void;
}

export function LayoutPanel({ project, spec, onApply }: LayoutPanelProps) {
  const [result, setResult] = useState<LayoutResult>();
  const [localError, setLocalError] = useState<string>();
  const valid =
    spec.trimWidthMm > 0 &&
    spec.trimHeightMm > 0 &&
    Number.isInteger(spec.quantity) &&
    spec.quantity > 0 &&
    spec.gapMm >= 0 &&
    spec.bleedMm >= 0;
  const runLayout = () => {
    if (project.items.length !== spec.quantity) {
      setLocalError(strings.imposition.createFirst);
      setResult(undefined);
      return;
    }
    setLocalError(undefined);
    const effectiveGapMm = effectiveFixedProductGapMm(spec);
    const geometric = layoutFixedSize({
      boundsMm: getImpositionBoxMm(project),
      trimWidthMm: spec.trimWidthMm,
      trimHeightMm: spec.trimHeightMm,
      quantity: spec.quantity,
      gapMm: effectiveGapMm,
      allowRotation: spec.allowRotation,
      allowScaleDown: spec.allowScaleDown,
      itemIds: project.items.map((item) => item.id),
    });
    const processed = applySharedCropMarkProcessing(
      geometric,
      getPrintableBoxMm(project.printProfile),
      { top: spec.bleedMm, right: spec.bleedMm, bottom: spec.bleedMm, left: spec.bleedMm },
      project.cropMarks,
    ).layout;
    setResult(processed);
    if (processed.geometricFit) onApply(processed);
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
        {strings.imposition.runLayout}
      </button>
      {effectiveFixedProductGapMm(spec) > spec.gapMm && (
        <p className="workflow-diagnostic">
          <Info size={14} />
          {strings.imposition.bleedGapAdjusted(
            spec.gapMm.toFixed(2),
            effectiveFixedProductGapMm(spec).toFixed(2),
          )}
        </p>
      )}
      {localError !== undefined && (
        <p className="workflow-diagnostic workflow-diagnostic--error">
          <TriangleAlert size={15} />
          {localError}
        </p>
      )}
      {result !== undefined && <LayoutSummary result={result} />}
    </section>
  );
}

function LayoutSummary({ result }: { result: LayoutResult }) {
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
