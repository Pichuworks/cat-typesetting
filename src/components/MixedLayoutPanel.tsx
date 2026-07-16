import { useState } from 'react';
import { Plus, Scissors, Trash2 } from 'lucide-react';
import {
  effectiveMixedProductGapMm,
  isProductSpacingConfigurationValid,
  type MixedProductCreationSpec,
  type ProductSpacingStrategy,
} from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';
import {
  applyCropMarkLayoutReservation,
  applyCropMarkProcessing,
  formatCutPlanSteps,
  resolveCropMarkLayoutBounds,
} from '@/crop-marks';
import type { LayoutResult, MixedSizeGroup } from '@/domain/layout';
import type { ProjectDocument } from '@/domain/project';
import { getImpositionBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { layoutMixedSize } from '@/layout';
import { LayoutSummary } from './LayoutPanel';

export interface MixedLayoutPanelProps {
  project: ProjectDocument;
  spec: MixedProductCreationSpec;
  onChange: (spec: MixedProductCreationSpec) => void;
  onCreate: (spec: MixedProductCreationSpec, result: LayoutResult) => void;
}

const numericValue = (value: number) => (Number.isFinite(value) ? value : 0);

const updateGroup = (
  groups: readonly MixedSizeGroup[],
  groupId: string,
  patch: Partial<MixedSizeGroup>,
) => groups.map((group) => (group.id === groupId ? { ...group, ...patch } : group));

const isValid = (spec: MixedProductCreationSpec) =>
  spec.groups.length > 0 &&
  spec.bleedMm >= 0 &&
  spec.safeMm >= 0 &&
  spec.gapMm >= 0 &&
  isProductSpacingConfigurationValid(spec) &&
  spec.groups.every(
    (group) =>
      group.name.trim().length > 0 &&
      group.trimWidthMm > 0 &&
      group.trimHeightMm > 0 &&
      Number.isInteger(group.quantity) &&
      group.quantity > 0 &&
      spec.safeMm * 2 <= group.trimWidthMm &&
      spec.safeMm * 2 <= group.trimHeightMm,
  );

export function MixedLayoutPanel({ project, spec, onChange, onCreate }: MixedLayoutPanelProps) {
  const [result, setResult] = useState<LayoutResult>();
  const totalQuantity = spec.groups.reduce((total, group) => total + group.quantity, 0);
  const effectiveGapMm = isProductSpacingConfigurationValid(spec)
    ? effectiveMixedProductGapMm(spec)
    : spec.gapMm;

  const runLayout = () => {
    const bleedInsetsMm = {
      top: spec.bleedMm,
      right: spec.bleedMm,
      bottom: spec.bleedMm,
      left: spec.bleedMm,
    };
    const reservation = resolveCropMarkLayoutBounds(
      getPrintableBoxMm(project.printProfile),
      getImpositionBoxMm(project),
      bleedInsetsMm,
      project.cropMarks,
    );
    const geometric = applyCropMarkLayoutReservation(
      layoutMixedSize({
        boundsMm: reservation.boundsMm,
        groups: spec.groups,
        gapMm: effectiveGapMm,
        optimization: spec.optimization,
      }),
      reservation,
    );
    const processed = applyCropMarkProcessing(
      geometric,
      getPrintableBoxMm(project.printProfile),
      bleedInsetsMm,
      project.cropMarks,
    ).layout;
    setResult(processed);
    if (processed.geometricFit) onCreate(spec, processed);
  };

  return (
    <section className="mixed-layout-section" aria-labelledby="mixed-layout-title">
      <div className="imposition-section-heading">
        <h3 id="mixed-layout-title">{strings.imposition.mixedGroups}</h3>
        <span>{strings.imposition.mixedSummary(spec.groups.length, totalQuantity)}</span>
      </div>
      <div className="mixed-group-list">
        {spec.groups.map((group, index) => (
          <fieldset className="mixed-group-row" key={group.id}>
            <legend>{strings.imposition.mixedGroup(index + 1)}</legend>
            <label className="mixed-name-field">
              <span>{strings.imposition.groupName}</span>
              <input
                aria-label={`${strings.imposition.mixedGroup(index + 1)} ${strings.imposition.groupName}`}
                value={group.name}
                onChange={(event) =>
                  onChange({
                    ...spec,
                    groups: updateGroup(spec.groups, group.id, { name: event.currentTarget.value }),
                  })
                }
              />
            </label>
            {(
              [
                ['trimWidthMm', strings.imposition.trimWidth],
                ['trimHeightMm', strings.imposition.trimHeight],
                ['quantity', strings.imposition.quantity],
              ] as const
            ).map(([field, label]) => (
              <label className="mixed-number-field" key={field}>
                <span>{label}</span>
                <input
                  aria-label={`${strings.imposition.mixedGroup(index + 1)} ${label}`}
                  type="number"
                  min={field === 'quantity' ? 1 : 0.1}
                  step={field === 'quantity' ? 1 : 0.1}
                  value={group[field]}
                  onChange={(event) =>
                    onChange({
                      ...spec,
                      groups: updateGroup(spec.groups, group.id, {
                        [field]: numericValue(event.currentTarget.valueAsNumber),
                      }),
                    })
                  }
                />
              </label>
            ))}
            <label className="mixed-rotation-field">
              <input
                type="checkbox"
                checked={group.allowRotation}
                onChange={(event) =>
                  onChange({
                    ...spec,
                    groups: updateGroup(spec.groups, group.id, {
                      allowRotation: event.currentTarget.checked,
                    }),
                  })
                }
              />
              {strings.imposition.allowRotation}
            </label>
            <button
              className="mixed-remove-button"
              type="button"
              aria-label={strings.imposition.removeMixedGroup(index + 1)}
              title={strings.imposition.removeMixedGroup(index + 1)}
              disabled={spec.groups.length === 1}
              onClick={() =>
                onChange({ ...spec, groups: spec.groups.filter((item) => item.id !== group.id) })
              }
            >
              <Trash2 size={15} />
            </button>
          </fieldset>
        ))}
      </div>
      <button
        className="mixed-add-button"
        type="button"
        onClick={() => {
          const nextIndex = spec.groups.length + 1;
          onChange({
            ...spec,
            groups: [
              ...spec.groups,
              {
                id: `mixed-group-${crypto.randomUUID()}`,
                name: strings.imposition.defaultMixedGroupName(nextIndex),
                trimWidthMm: 50,
                trimHeightMm: 70,
                quantity: 1,
                allowRotation: true,
              },
            ],
          });
        }}
      >
        <Plus size={15} />
        {strings.imposition.addMixedGroup}
      </button>
      <div className="mixed-options-grid">
        <label className="workflow-select">
          <span>{strings.imposition.optimization}</span>
          <select
            aria-label={strings.imposition.optimization}
            value={spec.optimization}
            onChange={(event) =>
              onChange({
                ...spec,
                optimization: event.currentTarget.value as MixedProductCreationSpec['optimization'],
              })
            }
          >
            <option value="cut-efficiency">{strings.imposition.cutEfficiency}</option>
            <option value="sheet-utilization">{strings.imposition.sheetUtilization}</option>
          </select>
        </label>
        <label className="workflow-select">
          <span>{strings.imposition.spacingStrategy}</span>
          <select
            aria-label={strings.imposition.spacingStrategy}
            value={spec.spacingStrategy ?? 'auto'}
            onChange={(event) => {
              const spacingStrategy = event.currentTarget.value as ProductSpacingStrategy;
              onChange({
                ...spec,
                spacingStrategy,
                ...(spacingStrategy === 'common-cut' && { gapMm: 0 }),
              });
            }}
          >
            <option value="auto">{strings.imposition.spacingAuto}</option>
            <option value="common-cut">{strings.imposition.spacingCommonCut}</option>
            <option value="white-gap">{strings.imposition.spacingWhiteGap}</option>
            <option value="independent-bleed">{strings.imposition.spacingIndependentBleed}</option>
            <option value="independent-channel">
              {strings.imposition.spacingIndependentChannel}
            </option>
          </select>
        </label>
        {(
          [
            ['bleedMm', strings.imposition.bleed],
            ['safeMm', strings.imposition.safe],
            ['gapMm', strings.imposition.gap],
          ] as const
        ).map(([field, label]) => (
          <label className="workflow-field" key={field}>
            <span>{label}</span>
            <span>
              <input
                aria-label={label}
                type="number"
                min="0"
                step="0.1"
                value={spec[field]}
                onChange={(event) =>
                  onChange({
                    ...spec,
                    [field]: numericValue(event.currentTarget.valueAsNumber),
                  })
                }
              />
              <small>mm</small>
            </span>
          </label>
        ))}
        {spec.spacingStrategy === 'independent-channel' && (
          <label className="workflow-field">
            <span>{strings.imposition.cuttingChannel}</span>
            <span>
              <input
                aria-label={strings.imposition.cuttingChannel}
                type="number"
                min="0.1"
                step="0.1"
                value={spec.cuttingChannelMm ?? 0}
                onChange={(event) =>
                  onChange({
                    ...spec,
                    cuttingChannelMm: numericValue(event.currentTarget.valueAsNumber),
                  })
                }
              />
              <small>mm</small>
            </span>
          </label>
        )}
        <label className="workflow-select">
          <span>{strings.imposition.shortagePolicy}</span>
          <select
            aria-label={strings.imposition.shortagePolicy}
            value={spec.assetShortagePolicy}
            onChange={(event) =>
              onChange({
                ...spec,
                assetShortagePolicy: event.currentTarget.value as 'blank' | 'cycle',
              })
            }
          >
            <option value="blank">{strings.imposition.shortageBlank}</option>
            <option value="cycle">{strings.imposition.shortageCycle}</option>
          </select>
        </label>
      </div>
      {spec.bleedMm > 0 &&
        (spec.spacingStrategy === 'common-cut' || spec.spacingStrategy === 'white-gap') && (
          <p className="workflow-diagnostic workflow-diagnostic--error">
            {strings.imposition.spacingBleedConflict}
          </p>
        )}
      {spec.spacingStrategy === 'independent-channel' && (spec.cuttingChannelMm ?? 0) <= 0 && (
        <p className="workflow-diagnostic workflow-diagnostic--error">
          {strings.imposition.cuttingChannelRequired}
        </p>
      )}
      {effectiveGapMm > spec.gapMm && (
        <p className="workflow-diagnostic">
          {(spec.spacingStrategy === 'independent-channel'
            ? strings.imposition.channelGapAdjusted
            : strings.imposition.bleedGapAdjusted)(
            spec.gapMm.toFixed(2),
            effectiveGapMm.toFixed(2),
          )}
        </p>
      )}
      <button
        className="primary-workflow-button"
        type="button"
        disabled={!isValid(spec)}
        onClick={runLayout}
      >
        {strings.imposition.calculateAndApply}
      </button>
      {result !== undefined && (
        <div className="mixed-result-grid">
          <LayoutSummary result={result} resolved={{ quantity: totalQuantity }} />
          {result.cutPlan !== undefined && (
            <section className="cut-plan-summary" aria-labelledby="cut-plan-title">
              <h4 id="cut-plan-title">
                <Scissors size={14} />
                {strings.imposition.cutPlan}
              </h4>
              <ol>
                {formatCutPlanSteps(result.cutPlan).map((step) => (
                  <li key={step}>{step.replace(/^\d+\.\s*/, '')}</li>
                ))}
              </ol>
            </section>
          )}
        </div>
      )}
    </section>
  );
}
