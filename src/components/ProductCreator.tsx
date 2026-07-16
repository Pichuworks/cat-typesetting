import {
  isProductSpacingConfigurationValid,
  type FixedProductCreationSpec,
  type ProductSpacingStrategy,
} from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';

export interface ProductCreatorProps {
  mode: FixedImpositionMode;
  spec: ImpositionWorkflowSpec;
  assetCount: number;
  onChange: (spec: ImpositionWorkflowSpec) => void;
  onCreate: () => void;
}

export type FixedImpositionMode =
  'fixed-size-fixed-quantity' | 'fixed-size-maximum-quantity' | 'fixed-quantity-maximum-size';

export type ImpositionMode = FixedImpositionMode | 'mixed-size';

export interface ImpositionWorkflowSpec extends FixedProductCreationSpec {
  aspectRatio: number;
}

type NumericField = readonly [
  keyof Pick<
    ImpositionWorkflowSpec,
    'trimWidthMm' | 'trimHeightMm' | 'quantity' | 'aspectRatio' | 'bleedMm' | 'safeMm' | 'gapMm'
  >,
  string,
  number,
  'mm' | '',
];

const fieldsForMode = (mode: FixedImpositionMode): NumericField[] => [
  ...(mode === 'fixed-quantity-maximum-size'
    ? ([
        ['quantity', strings.imposition.quantity, 1, ''],
        ['aspectRatio', strings.imposition.aspectRatio, 0.01, ''],
      ] satisfies NumericField[])
    : ([
        ['trimWidthMm', strings.imposition.trimWidth, 0.1, 'mm'],
        ['trimHeightMm', strings.imposition.trimHeight, 0.1, 'mm'],
        ...(mode === 'fixed-size-fixed-quantity'
          ? ([['quantity', strings.imposition.quantity, 1, '']] satisfies NumericField[])
          : []),
      ] satisfies NumericField[])),
  ['bleedMm', strings.imposition.bleed, 0.1, 'mm'],
  ['safeMm', strings.imposition.safe, 0.1, 'mm'],
  ['gapMm', strings.imposition.gap, 0.1, 'mm'],
];

export function ProductCreator({
  mode,
  spec,
  assetCount,
  onChange,
  onCreate,
}: ProductCreatorProps) {
  const valid =
    Number.isInteger(spec.quantity) &&
    spec.quantity > 0 &&
    spec.aspectRatio > 0 &&
    spec.bleedMm >= 0 &&
    spec.safeMm >= 0 &&
    spec.gapMm >= 0 &&
    isProductSpacingConfigurationValid(spec) &&
    (mode === 'fixed-quantity-maximum-size' ||
      (spec.trimWidthMm > 0 &&
        spec.trimHeightMm > 0 &&
        spec.safeMm * 2 <= spec.trimWidthMm &&
        spec.safeMm * 2 <= spec.trimHeightMm));
  return (
    <section className="imposition-section" aria-labelledby="product-creator-title">
      <div className="imposition-section-heading">
        <h3 id="product-creator-title">
          {mode === 'fixed-size-fixed-quantity'
            ? strings.imposition.productSection
            : strings.imposition.parametersSection}
        </h3>
        <span>{strings.imposition.availableAssets(assetCount)}</span>
      </div>
      <div className="workflow-field-grid">
        {fieldsForMode(mode).map(([field, label, step, suffix]) => (
          <label className="workflow-field" key={field}>
            <span>{label}</span>
            <span>
              <input
                aria-label={label}
                type="number"
                min={field === 'quantity' ? 1 : field === 'aspectRatio' ? 0.01 : 0}
                step={step}
                value={spec[field]}
                onChange={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  onChange({ ...spec, [field]: Number.isFinite(value) ? value : 0 });
                }}
              />
              {suffix !== '' && <small>{suffix}</small>}
            </span>
          </label>
        ))}
      </div>
      <div className="workflow-options">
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
                onChange={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  onChange({
                    ...spec,
                    cuttingChannelMm: Number.isFinite(value) ? value : 0,
                  });
                }}
              />
              <small>mm</small>
            </span>
          </label>
        )}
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
      <div className="workflow-options">
        <label>
          <input
            type="checkbox"
            checked={spec.allowRotation}
            onChange={(event) => onChange({ ...spec, allowRotation: event.currentTarget.checked })}
          />
          {strings.imposition.allowRotation}
        </label>
        {mode === 'fixed-size-fixed-quantity' && (
          <label>
            <input
              type="checkbox"
              checked={spec.allowScaleDown}
              onChange={(event) =>
                onChange({ ...spec, allowScaleDown: event.currentTarget.checked })
              }
            />
            {strings.imposition.allowScaleDown}
          </label>
        )}
      </div>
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
      {mode === 'fixed-size-fixed-quantity' && (
        <button
          className="primary-workflow-button"
          type="button"
          disabled={!valid}
          onClick={onCreate}
        >
          {strings.imposition.createProducts}
        </button>
      )}
    </section>
  );
}
