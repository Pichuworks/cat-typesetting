import type { FixedProductCreationSpec } from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';

export interface ProductCreatorProps {
  spec: FixedProductCreationSpec;
  assetCount: number;
  onChange: (spec: FixedProductCreationSpec) => void;
  onCreate: () => void;
}

const numericFields = [
  ['trimWidthMm', strings.imposition.trimWidth, 0.1],
  ['trimHeightMm', strings.imposition.trimHeight, 0.1],
  ['quantity', strings.imposition.quantity, 1],
  ['bleedMm', strings.imposition.bleed, 0.1],
  ['safeMm', strings.imposition.safe, 0.1],
  ['gapMm', strings.imposition.gap, 0.1],
] as const;

export function ProductCreator({ spec, assetCount, onChange, onCreate }: ProductCreatorProps) {
  const valid =
    spec.trimWidthMm > 0 &&
    spec.trimHeightMm > 0 &&
    Number.isInteger(spec.quantity) &&
    spec.quantity > 0 &&
    spec.bleedMm >= 0 &&
    spec.safeMm >= 0 &&
    spec.gapMm >= 0 &&
    spec.safeMm * 2 <= spec.trimWidthMm &&
    spec.safeMm * 2 <= spec.trimHeightMm;
  return (
    <section className="imposition-section" aria-labelledby="product-creator-title">
      <div className="imposition-section-heading">
        <h3 id="product-creator-title">{strings.imposition.productSection}</h3>
        <span>{`${assetCount} 个可用资源`}</span>
      </div>
      <div className="workflow-field-grid">
        {numericFields.map(([field, label, step]) => (
          <label className="workflow-field" key={field}>
            <span>{label}</span>
            <span>
              <input
                aria-label={label}
                type="number"
                min={field === 'quantity' ? 1 : 0}
                step={step}
                value={spec[field]}
                onChange={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  onChange({ ...spec, [field]: Number.isFinite(value) ? value : 0 });
                }}
              />
              {field !== 'quantity' && <small>mm</small>}
            </span>
          </label>
        ))}
      </div>
      <div className="workflow-options">
        <label>
          <input
            type="checkbox"
            checked={spec.allowRotation}
            onChange={(event) => onChange({ ...spec, allowRotation: event.currentTarget.checked })}
          />
          {strings.imposition.allowRotation}
        </label>
        <label>
          <input
            type="checkbox"
            checked={spec.allowScaleDown}
            onChange={(event) => onChange({ ...spec, allowScaleDown: event.currentTarget.checked })}
          />
          {strings.imposition.allowScaleDown}
        </label>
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
      <button
        className="primary-workflow-button"
        type="button"
        disabled={!valid}
        onClick={onCreate}
      >
        {strings.imposition.createProducts}
      </button>
    </section>
  );
}
