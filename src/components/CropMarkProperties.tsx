import { CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { strings } from '@/app/i18n';
import { generateCropMarks } from '@/crop-marks';
import { CropMarkSpecSchema, type CropMarkSpec } from '@/domain/layout';
import type { ProjectDocument } from '@/domain/project';
import { getImpositionBoxMm } from '@/geometry/boxes';

export interface CropMarkPropertiesProps {
  project: ProjectDocument;
  onChange: (spec: CropMarkSpec) => void;
}

const numberFields = [
  ['lengthMm', strings.properties.cropMarkLength, 0.01],
  ['offsetMm', strings.properties.cropMarkOffset, 0],
  ['clearanceMm', strings.properties.cropMarkClearance, 0],
  ['strokeMm', strings.properties.cropMarkStroke, 0.01],
] as const;

/** Edit crop-mark modes supported by the deterministic renderer. */
export function CropMarkProperties({ project, onChange }: CropMarkPropertiesProps) {
  const spec = project.cropMarks;
  const result = generateCropMarks(
    project.items.map((item) => ({
      id: item.id,
      trimBoxMm: item.trimBoxMm,
      bleedInsetsMm: item.bleedInsetsMm,
    })),
    getImpositionBoxMm(project),
    spec,
    'imposition',
  );
  const update = <Key extends keyof CropMarkSpec>(key: Key, value: CropMarkSpec[Key]) => {
    const parsed = CropMarkSpecSchema.safeParse({ ...spec, [key]: value });
    if (parsed.success) onChange(parsed.data);
  };

  return (
    <section className="property-section crop-mark-properties">
      <h3>{strings.properties.cropMarks}</h3>
      <label className="crop-mark-toggle">
        <input
          type="checkbox"
          checked={spec.enabled}
          onChange={(event) => update('enabled', event.currentTarget.checked)}
        />
        {strings.properties.cropMarksEnabled}
      </label>
      <div className="image-select-grid">
        <label className="field-stack">
          <span>{strings.properties.cropMarkStrategy}</span>
          <select
            aria-label={strings.properties.cropMarkStrategy}
            value={spec.strategy}
            onChange={(event) =>
              update('strategy', event.currentTarget.value as CropMarkSpec['strategy'])
            }
          >
            <option value="auto">{strings.properties.cropMarkStrategyAuto}</option>
            <option value="shared-grid">{strings.properties.cropMarkStrategyShared}</option>
            <option value="per-item">{strings.properties.cropMarkStrategyPerItem}</option>
          </select>
        </label>
        <label className="field-stack">
          <span>{strings.properties.cropMarkStyle}</span>
          <select
            aria-label={strings.properties.cropMarkStyle}
            value={spec.style}
            onChange={(event) =>
              update('style', event.currentTarget.value as CropMarkSpec['style'])
            }
          >
            <option value="single">{strings.properties.cropMarkStyleSingle}</option>
            <option value="double">{strings.properties.cropMarkStyleDouble}</option>
          </select>
        </label>
        <label className="field-stack">
          <span>{strings.properties.cropMarkCollision}</span>
          <select
            aria-label={strings.properties.cropMarkCollision}
            value={spec.collisionPolicy}
            onChange={(event) =>
              update(
                'collisionPolicy',
                event.currentTarget.value as CropMarkSpec['collisionPolicy'],
              )
            }
          >
            <option value="switch-to-shared">{strings.properties.cropMarkSwitchShared}</option>
            <option value="shorten">{strings.properties.cropMarkShorten}</option>
            <option value="hide-conflicting">{strings.properties.cropMarkHide}</option>
            <option value="error">{strings.properties.cropMarkError}</option>
          </select>
        </label>
        <label className="field-stack">
          <span>{strings.properties.cropMarkColor}</span>
          <select
            aria-label={strings.properties.cropMarkColor}
            value={spec.colorMode}
            onChange={(event) =>
              update('colorMode', event.currentTarget.value as CropMarkSpec['colorMode'])
            }
          >
            <option value="neutral-black">{strings.properties.cropMarkNeutralBlack}</option>
            <option value="100k" disabled>
              {strings.properties.cropMark100K}
            </option>
            <option value="registration" disabled>
              {strings.properties.cropMarkRegistration}
            </option>
          </select>
        </label>
        <label className="field-stack">
          <span>{strings.properties.cropMarkReserveSpace}</span>
          <select
            aria-label={strings.properties.cropMarkReserveSpace}
            value={spec.reserveSpace}
            onChange={(event) =>
              update('reserveSpace', event.currentTarget.value as CropMarkSpec['reserveSpace'])
            }
          >
            <option value="automatic">{strings.properties.cropMarkReserveAutomatic}</option>
            <option value="manual">{strings.properties.cropMarkReserveManual}</option>
            <option value="none">{strings.properties.cropMarkReserveNone}</option>
          </select>
        </label>
      </div>
      <div className="numeric-field-grid">
        {numberFields.map(([field, label, minimum]) => (
          <label className="numeric-field" key={`${field}-${spec[field]}`}>
            <span>{label}</span>
            <span>
              <input
                aria-label={label}
                type="number"
                min={minimum}
                step="0.01"
                defaultValue={spec[field]}
                onBlur={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(value) && value >= minimum) update(field, value);
                  else event.currentTarget.value = String(spec[field]);
                }}
              />
              <small>mm</small>
            </span>
          </label>
        ))}
      </div>
      <p className="notice-text">
        <Info size={14} />
        {strings.properties.cropMarkBoundary}
      </p>
      <div className="crop-mark-status" data-fit={result.processingFit} role="status">
        {result.processingFit ? <CheckCircle2 size={15} /> : <TriangleAlert size={15} />}
        <strong>
          {result.processingFit
            ? strings.properties.cropMarkFit(result.segments.length)
            : strings.properties.cropMarkNotFit(result.segments.length)}
        </strong>
      </div>
      {result.diagnostics.map((diagnostic, index) => (
        <p
          className="crop-mark-diagnostic"
          data-severity={diagnostic.severity}
          key={`${diagnostic.code}-${index}`}
        >
          <TriangleAlert size={14} />
          {diagnostic.message}
        </p>
      ))}
    </section>
  );
}
