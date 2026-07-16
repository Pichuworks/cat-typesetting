import { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Download, LoaderCircle, Square, TriangleAlert, X } from 'lucide-react';
import { renderProgressMessage, strings } from '@/app/i18n';
import { PpiThresholdsSchema, type PpiThresholds } from '@/domain/ppi';
import type { ProjectDocument } from '@/domain/project';
import {
  exportEncoders,
  evaluateOutputRecipeConsistency,
  getExportEncoder,
  getRequiredImagingCapabilityStatus,
  loadProfessionalRenderJob,
  type ProfessionalRenderProgress,
  type ProfessionalRenderResult,
} from '@/export';
import { getPaperBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { openStudioDatabase } from '@/persistence/database';
import { buildRenderPlan, RenderPlanBuildError, type RenderPlan } from '@/rendering';

export interface ExportDialogProps {
  project: ProjectDocument;
  onChangeFormat: (format: 'jpeg' | 'png' | 'pdf' | 'tiff') => void;
  onChangePpi: (ppi: number) => void;
  onChangePpiThresholds: (thresholds: PpiThresholds) => void;
  onChangeRange: (range: 'printable-box' | 'paper-box') => void;
  onChangeOutputProfile: (profileId: string) => void;
  onProgress: (progress: ProfessionalRenderProgress | undefined) => void;
  onClose: () => void;
}

const formatBytes = (bytes: number) => {
  const units = ['B', 'KiB', 'MiB', 'GiB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
};

const safeFileName = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();

const downloadResult = (project: ProjectDocument, result: ProfessionalRenderResult) => {
  const url = URL.createObjectURL(result.blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeFileName(project.name) || 'imposition'}.${result.extension}`;
  anchor.click();
  const cleanupDelayMs = result.storage === 'opfs' ? 5 * 60 * 1000 : 0;
  setTimeout(() => {
    URL.revokeObjectURL(url);
    void result.dispose?.();
  }, cleanupDelayMs);
};

const planFor = (project: ProjectDocument) => {
  try {
    return { plan: buildRenderPlan(project) } as const;
  } catch (error) {
    return {
      error:
        error instanceof RenderPlanBuildError
          ? error.diagnostics.map((diagnostic) => diagnostic.message).join('\n')
          : error instanceof Error
            ? error.message
            : String(error),
    } as const;
  }
};

const downstreamAdviceFor = (project: ProjectDocument) => {
  const profile = project.printProfile;
  const application = strings.printProfile.applicationOptions[profile.workflow.application];
  const controller = profile.workflow.controller?.trim();
  const workflow =
    controller !== undefined && controller.toLocaleLowerCase() !== application.toLocaleLowerCase()
      ? `${application} · ${controller}`
      : application;
  return strings.export.downstreamAdvice(
    workflow,
    profile.paper.name,
    profile.orientation === 'portrait'
      ? strings.printProfile.portrait
      : strings.printProfile.landscape,
    profile.condition.borderless
      ? strings.printProfile.borderlessMode
      : strings.printProfile.bordered,
    strings.printProfile.outputCanvasOptions[profile.outputRecipe.canvas],
    strings.printProfile.downstreamScalingOptions[profile.outputRecipe.downstreamScaling],
  );
};

export function ExportDialog({
  project,
  onChangeFormat,
  onChangePpi,
  onChangePpiThresholds,
  onChangeRange,
  onChangeOutputProfile,
  onProgress,
  onClose,
}: ExportDialogProps) {
  const planned = useMemo(() => planFor(project), [project]);
  const plan = 'plan' in planned ? planned.plan : undefined;
  const encoder = getExportEncoder(project.export.format);
  const estimate = plan === undefined ? undefined : encoder.estimate({ plan });
  const encoderCapability = getRequiredImagingCapabilityStatus();
  const encoderSupported = encoder.isSupported();
  const [progress, setProgress] = useState<ProfessionalRenderProgress>();
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<ProfessionalRenderResult>();
  const controller = useRef<AbortController | undefined>(undefined);
  const paper = getPaperBoxMm(project.printProfile);
  const printable = getPrintableBoxMm(project.printProfile);
  const recipeConsistency = evaluateOutputRecipeConsistency(project.printProfile, project.export);
  const actualRecipe = `${project.export.format.toUpperCase()} / ${project.export.range === 'printable-box' ? 'Printable Box' : 'Paper Box'}`;
  const expectedRecipe = `${recipeConsistency.expected.formats
    .map((format) => format.toUpperCase())
    .join(
      '/',
    )} / ${recipeConsistency.expected.range === 'printable-box' ? 'Printable Box' : 'Paper Box'}`;
  const running = progress !== undefined && progress.progress < 1;
  const commitPpiThreshold = (key: keyof PpiThresholds, element: HTMLInputElement) => {
    const value = element.valueAsNumber;
    const next = { ...project.ppiThresholds, [key]: value };
    const parsed = PpiThresholdsSchema.safeParse(next);
    if (!parsed.success) {
      element.value = String(project.ppiThresholds[key]);
      return;
    }
    onChangePpiThresholds(parsed.data);
  };

  const updateProgress = (next: ProfessionalRenderProgress | undefined) => {
    setProgress(next);
    onProgress(next);
  };

  const start = async (currentPlan: RenderPlan) => {
    const nextController = new AbortController();
    controller.current?.abort();
    controller.current = nextController;
    setError(undefined);
    setResult(undefined);
    updateProgress({
      stage: 'resource-loading',
      progress: 0.05,
      detail: { kind: 'resource-loading' },
    });
    let database: Awaited<ReturnType<typeof openStudioDatabase>> | undefined;
    try {
      database = await openStudioDatabase();
      const job = await loadProfessionalRenderJob(database, currentPlan);
      if (nextController.signal.aborted)
        throw new DOMException(strings.export.cancelledError, 'AbortError');
      const rendered = await getExportEncoder(currentPlan.output.format).encodeVerified({
        ...job,
        signal: nextController.signal,
        onProgress: updateProgress,
      });
      setResult(rendered);
      downloadResult(project, rendered);
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') {
        setError(strings.export.cancelled);
      } else {
        setError(caught instanceof Error ? caught.message : String(caught));
      }
      updateProgress(undefined);
    } finally {
      database?.close();
      if (controller.current === nextController) controller.current = undefined;
    }
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="export-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={strings.export.title}
      >
        <header className="dialog-header">
          <div>
            <h2>{strings.export.title}</h2>
            <p>{strings.export.subtitle}</p>
          </div>
          <button
            type="button"
            aria-label={strings.export.close}
            title={strings.export.close}
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>
        <div className="export-dialog-body">
          <section className="export-settings" aria-label={strings.export.settings}>
            <label>
              <span>{strings.properties.exportFormat}</span>
              <select
                aria-label={strings.properties.exportFormat}
                value={project.export.format}
                disabled={running}
                onChange={(event) =>
                  onChangeFormat(event.currentTarget.value as 'jpeg' | 'png' | 'pdf' | 'tiff')
                }
              >
                {exportEncoders.map((candidate) => (
                  <option
                    key={candidate.id}
                    value={candidate.id}
                    disabled={!candidate.isSupported()}
                  >
                    {strings.export.formatLabels[candidate.id]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{strings.properties.exportPpi}</span>
              <input
                aria-label={strings.properties.exportPpi}
                type="number"
                min="72"
                max="2400"
                step="1"
                disabled={running}
                value={project.export.ppi}
                onChange={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (Number.isInteger(value) && value >= 72 && value <= 2400) onChangePpi(value);
                }}
              />
            </label>
            <label>
              <span>{strings.export.rangeSetting}</span>
              <select
                aria-label={strings.export.rangeSetting}
                value={project.export.range}
                disabled={running}
                onChange={(event) =>
                  onChangeRange(event.currentTarget.value as 'printable-box' | 'paper-box')
                }
              >
                <option value="printable-box">{strings.export.rangePrintable}</option>
                <option value="paper-box">{strings.export.rangePaper}</option>
              </select>
            </label>
            <fieldset className="export-ppi-thresholds">
              <legend>{strings.export.ppiThresholds}</legend>
              <div>
                {(
                  [
                    ['high', strings.export.ppiThresholdHigh],
                    ['normal', strings.export.ppiThresholdNormal],
                    ['low', strings.export.ppiThresholdLow],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key}>
                    <span>{label}</span>
                    <input
                      key={`${key}-${project.ppiThresholds[key]}`}
                      aria-label={label}
                      type="number"
                      min="1"
                      max="2400"
                      step="1"
                      disabled={running}
                      defaultValue={project.ppiThresholds[key]}
                      onBlur={(event) => commitPpiThreshold(key, event.currentTarget)}
                    />
                  </label>
                ))}
              </div>
              <p>{strings.export.ppiThresholdHint}</p>
            </fieldset>
            {(project.export.format === 'png' || project.export.format === 'tiff') && (
              <label>
                <span>{strings.export.outputProfile}</span>
                <select
                  aria-label={strings.export.outputProfile}
                  value={project.export.outputProfileResourceId}
                  disabled={running}
                  onChange={(event) => onChangeOutputProfile(event.currentTarget.value)}
                >
                  <option value="builtin-srgb">{strings.export.builtinSrgb}</option>
                  {project.profiles.map((profile) => (
                    <option
                      key={profile.id}
                      value={profile.id}
                      disabled={profile.relinkState !== 'linked' || profile.colorSpace !== 'rgb'}
                    >
                      {profile.name} · {profile.colorSpace.toUpperCase()}
                      {profile.relinkState === 'missing' ? ` · ${strings.profiles.missing}` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
          {plan === undefined ? (
            <p className="export-error" role="alert">
              <TriangleAlert size={16} />
              {'error' in planned ? planned.error : ''}
            </p>
          ) : (
            <>
              <section className="export-summary" aria-label={strings.export.summary}>
                <Summary
                  label={strings.export.paper}
                  value={`${paper.width} × ${paper.height} mm`}
                />
                <Summary
                  label="Printable Box"
                  value={`${printable.width} × ${printable.height} mm`}
                />
                <Summary
                  label={strings.export.range}
                  value={`${plan.output.widthMm} × ${plan.output.heightMm} mm`}
                />
                <Summary
                  label={strings.export.pixels}
                  value={`${plan.output.widthPx} × ${plan.output.heightPx} px`}
                />
                <Summary
                  label={strings.export.memory8}
                  value={formatBytes(estimate?.estimatedRawBytes ?? 0)}
                />
                <Summary
                  label={strings.export.memory16}
                  value={formatBytes(plan.memory.rgb16Bytes)}
                />
                <Summary
                  label={strings.export.memoryFloat}
                  value={formatBytes(plan.memory.floatRgbaEquivalentBytes)}
                />
                <Summary
                  label={strings.export.memoryPeak}
                  value={`${formatBytes(estimate?.estimatedPeakBytes ?? 0)} · ${
                    estimate?.memoryRisk === 'normal'
                      ? strings.export.memoryNormal
                      : estimate?.memoryRisk === 'warning'
                        ? strings.export.memoryWarning
                        : strings.export.memoryBlocked
                  }`}
                  warning={estimate?.memoryRisk !== 'normal'}
                />
                <Summary
                  label={strings.export.encoder}
                  value={`${encoder.label} · ${
                    encoderSupported
                      ? strings.export.encoderSupported
                      : strings.export.encoderMissing(encoderCapability.missing.join(', '))
                  }`}
                  warning={!encoderSupported}
                />
                <Summary
                  label={strings.export.lowPpi}
                  value={strings.export.itemCount(plan.preflight.lowPpiImageIds.length)}
                  warning={plan.preflight.lowPpiImageIds.length > 0}
                />
                <Summary
                  label={strings.export.qualityWarnings}
                  value={strings.export.itemCount(plan.preflight.qualityWarningItemIds.length)}
                  warning={plan.preflight.qualityWarningItemIds.length > 0}
                />
                <Summary
                  label={strings.export.outsideImposition}
                  value={strings.export.itemCount(plan.preflight.outsideImpositionItemIds.length)}
                  warning={plan.preflight.outsideImpositionItemIds.length > 0}
                />
                <Summary
                  label={strings.export.outsidePrintable}
                  value={strings.export.itemCount(plan.preflight.outsidePrintableItemIds.length)}
                  warning={plan.preflight.outsidePrintableItemIds.length > 0}
                />
                <Summary
                  label={strings.export.unfilledBleed}
                  value={strings.export.itemCount(plan.preflight.unfilledBleedItemIds.length)}
                  warning={plan.preflight.unfilledBleedItemIds.length > 0}
                />
                <Summary
                  label={strings.export.color}
                  value={
                    project.export.format === 'pdf'
                      ? strings.export.pdfColorBoundary
                      : strings.export.colorManagedRaster
                  }
                />
                <Summary label={strings.export.downstream} value={downstreamAdviceFor(project)} />
                <Summary
                  label={strings.export.recipeConsistency}
                  value={
                    recipeConsistency.matches
                      ? strings.export.recipeMatches
                      : strings.export.recipeMismatch(actualRecipe, expectedRecipe)
                  }
                  warning={!recipeConsistency.matches}
                />
                <Summary
                  label={strings.export.processing}
                  value={
                    plan.processingFit
                      ? strings.export.processingReady
                      : strings.export.processingBlocked
                  }
                  warning={!plan.processingFit}
                />
              </section>
              {plan.diagnostics.length > 0 && (
                <ul className="export-diagnostics">
                  {plan.diagnostics.map((diagnostic) => (
                    <li key={diagnostic.code}>
                      <TriangleAlert size={14} />
                      {diagnostic.message}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {progress !== undefined && (
            <section className="export-progress" aria-live="polite">
              <div>
                <LoaderCircle className={running ? 'spinner' : ''} size={16} />
                <strong>{renderProgressMessage(progress.detail)}</strong>
                <span>{Math.round(progress.progress * 100)}%</span>
              </div>
              <progress max="1" value={progress.progress} />
            </section>
          )}
          {error !== undefined && (
            <p className="export-error" role="alert">
              <TriangleAlert size={16} />
              {error}
            </p>
          )}
          {result !== undefined && (
            <p className="export-success" role="status">
              <CheckCircle2 size={16} />
              {strings.export.verified(
                result.verification.widthPx,
                result.verification.heightPx,
                result.verification.ppiX,
                result.verification.bitsPerSample[0] ?? 0,
              )}{' '}
              ·{' '}
              {result.storage === 'opfs'
                ? strings.export.storageOpfs
                : strings.export.storageMemory}
            </p>
          )}
        </div>
        <footer className="dialog-actions">
          <button type="button" onClick={onClose} disabled={running}>
            {strings.export.close}
          </button>
          {running ? (
            <button
              className="danger-button"
              type="button"
              onClick={() => controller.current?.abort()}
            >
              <Square size={14} fill="currentColor" />
              {strings.export.cancel}
            </button>
          ) : (
            <button
              className="primary-button"
              type="button"
              disabled={
                plan === undefined ||
                !plan.processingFit ||
                estimate?.memoryRisk === 'blocked' ||
                !encoderSupported
              }
              onClick={() => plan !== undefined && void start(plan)}
            >
              <Download size={15} />
              {strings.export.start}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
}

function Summary({
  label,
  value,
  warning = false,
}: {
  label: string;
  value: string;
  warning?: boolean;
}) {
  return (
    <div className="export-summary-row" data-warning={warning}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
