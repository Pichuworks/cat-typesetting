import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, Plus, Ruler, Save, Trash2, Upload, X } from 'lucide-react';
import { strings } from '@/app/i18n';
import { parsePrintProfileJson, serializePrintProfileJson } from '@/domain/print-profile-io';
import { PrintConditionProfileSchema, type PrintConditionProfile } from '@/domain/print-profile';
import { getPrintableBoxMm } from '@/geometry/boxes';
import { getPrintablePageInsets } from '@/geometry/feed-insets';
import { openStudioDatabase } from '@/persistence/database';
import {
  listPrintProfiles,
  removePrintProfile,
  savePrintProfile,
} from '@/persistence/print-profile-repository';
import { listFactoryPrintProfiles, listPaperPresets } from '@/presets';

export interface PrintProfileDialogProps {
  currentProfile: PrintConditionProfile;
  persistenceEnabled: boolean;
  onApply: (profile: PrintConditionProfile) => void;
  onClose: () => void;
}

type FeedInsetKey = keyof PrintConditionProfile['hardInsetsFeedRelativeMm'];
type PageInsetKey = keyof PrintConditionProfile['userSafetyInsetsMm'];

const cloneProfile = (profile: PrintConditionProfile) => PrintConditionProfileSchema.parse(profile);
const newId = () => `user-${crypto.randomUUID()}`;

const asUserCopy = (
  profile: PrintConditionProfile,
  suffix: string = strings.printProfile.copySuffix,
): PrintConditionProfile => ({
  ...cloneProfile(profile),
  id: newId(),
  name: `${profile.name} ${suffix}`,
  source: 'user-created',
  exampleValueNotice: profile.exampleValueNotice,
  requiresMeasurement: true,
});

const safeFileName = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim();

const errorMessage = (caught: unknown) =>
  caught instanceof Error ? caught.message : String(caught);

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
};

const downloadProfile = (profile: PrintConditionProfile) => {
  const blob = new Blob([serializePrintProfileJson(profile)], { type: 'application/json' });
  downloadBlob(blob, `${safeFileName(profile.name) || 'print-profile'}.json`);
};

export function PrintProfileDialog({
  currentProfile,
  persistenceEnabled,
  onApply,
  onClose,
}: PrintProfileDialogProps) {
  const factories = useMemo(() => listFactoryPrintProfiles(), []);
  const papers = useMemo(() => listPaperPresets(), []);
  const [saved, setSaved] = useState<PrintConditionProfile[]>([]);
  const [draft, setDraft] = useState(() => cloneProfile(currentProfile));
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();
  const [calibrationGenerating, setCalibrationGenerating] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!persistenceEnabled) return;
    let active = true;
    void (async () => {
      const database = await openStudioDatabase();
      try {
        const profiles = (await listPrintProfiles(database)).map((record) => record.profile);
        if (active) setSaved(profiles);
      } finally {
        database.close();
      }
    })().catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : String(caught));
    });
    return () => {
      active = false;
    };
  }, [persistenceEnabled]);

  const update = (updater: (profile: PrintConditionProfile) => PrintConditionProfile) => {
    setDraft((current) =>
      updater(current.source === 'factory-preset' ? asUserCopy(current) : current),
    );
    setMessage(undefined);
    setError(undefined);
  };

  const replaceDraft = (profile: PrintConditionProfile, nextMessage?: string) => {
    setDraft(cloneProfile(profile));
    setMessage(nextMessage);
    setError(undefined);
  };

  const validate = (profile = draft) => {
    const result = PrintConditionProfileSchema.safeParse(profile);
    if (!result.success) {
      setError(
        strings.printProfile.invalid(result.error.issues[0]?.message ?? result.error.message),
      );
      return undefined;
    }
    setError(undefined);
    return result.data;
  };

  const downloadCalibration = async () => {
    const valid = validate();
    if (valid === undefined) return;
    setCalibrationGenerating(true);
    setMessage(undefined);
    try {
      const { generateCalibrationPdf } = await import('@/export/calibration-pdf');
      const result = await generateCalibrationPdf(valid);
      const bytes = Uint8Array.from(result.bytes);
      downloadBlob(
        new Blob([bytes.buffer], { type: 'application/pdf' }),
        `${safeFileName(valid.name) || 'print-profile'}-calibration.pdf`,
      );
      setMessage(strings.printProfile.calibrationDownloaded(result.plan.referenceLengthMm));
      setError(undefined);
    } catch (caught: unknown) {
      setError(strings.printProfile.operationFailed(errorMessage(caught)));
    } finally {
      setCalibrationGenerating(false);
    }
  };

  const persistMeasured = async () => {
    const measured = validate({
      ...(draft.source === 'factory-preset'
        ? asUserCopy(draft, strings.printProfile.measuredSuffix)
        : draft),
      source: 'measured',
      exampleValueNotice: false,
      requiresMeasurement: false,
    });
    if (measured === undefined) return;
    try {
      if (persistenceEnabled) {
        const database = await openStudioDatabase();
        try {
          await savePrintProfile(database, measured);
          setSaved((current) => [
            measured,
            ...current.filter((profile) => profile.id !== measured.id),
          ]);
        } finally {
          database.close();
        }
      }
      setDraft(measured);
      onApply(measured);
      setMessage(strings.printProfile.saved);
      setError(undefined);
    } catch (caught: unknown) {
      setError(strings.printProfile.operationFailed(errorMessage(caught)));
    }
  };

  const deleteSaved = async () => {
    if (!saved.some((profile) => profile.id === draft.id) || !persistenceEnabled) return;
    try {
      const database = await openStudioDatabase();
      try {
        await removePrintProfile(database, draft.id);
      } finally {
        database.close();
      }
      setSaved((current) => current.filter((profile) => profile.id !== draft.id));
      replaceDraft(asUserCopy(currentProfile), strings.printProfile.deleted);
    } catch (caught: unknown) {
      setError(strings.printProfile.operationFailed(errorMessage(caught)));
    }
  };

  const printable = (() => {
    try {
      return getPrintableBoxMm(PrintConditionProfileSchema.parse(draft));
    } catch {
      return undefined;
    }
  })();
  const pageInsets = (() => {
    try {
      return getPrintablePageInsets(PrintConditionProfileSchema.parse(draft));
    } catch {
      return undefined;
    }
  })();
  const paperPreset = papers.some((paper) => paper.id === draft.paper.id)
    ? draft.paper.id
    : 'custom';
  const savedDraft = saved.some((profile) => profile.id === draft.id);

  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="print-profile-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={strings.printProfile.title}
      >
        <header className="dialog-header">
          <div>
            <h2>{strings.printProfile.title}</h2>
            <p>{strings.printProfile.subtitle}</p>
          </div>
          <button type="button" aria-label={strings.printProfile.close} onClick={onClose}>
            <X size={17} />
          </button>
        </header>

        <div className="profile-library-bar">
          <label>
            <span>{strings.printProfile.library}</span>
            <select
              aria-label={strings.printProfile.library}
              value={
                factories.some((profile) => profile.id === draft.id)
                  ? `factory:${draft.id}`
                  : savedDraft
                    ? `saved:${draft.id}`
                    : 'draft'
              }
              onChange={(event) => {
                const [kind, id] = event.currentTarget.value.split(':');
                const profile = (kind === 'factory' ? factories : saved).find(
                  (candidate) => candidate.id === id,
                );
                if (profile !== undefined) replaceDraft(profile);
              }}
            >
              {!factories.some((profile) => profile.id === draft.id) && !savedDraft && (
                <option value="draft">{strings.printProfile.unsavedProfile}</option>
              )}
              <optgroup label={strings.printProfile.factoryGroup}>
                {factories.map((profile) => (
                  <option key={profile.id} value={`factory:${profile.id}`}>
                    {profile.name}
                  </option>
                ))}
              </optgroup>
              {saved.length > 0 && (
                <optgroup label={strings.printProfile.savedGroup}>
                  {saved.map((profile) => (
                    <option key={profile.id} value={`saved:${profile.id}`}>
                      {profile.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          <div className="profile-library-actions">
            <IconAction
              label={strings.printProfile.newProfile}
              onClick={() =>
                replaceDraft(asUserCopy(currentProfile, strings.printProfile.newSuffix))
              }
            >
              <Plus size={15} />
            </IconAction>
            <IconAction
              label={strings.printProfile.copyProfile}
              onClick={() => replaceDraft(asUserCopy(draft))}
            >
              <Copy size={15} />
            </IconAction>
            <IconAction
              label={strings.printProfile.importJson}
              onClick={() => importInput.current?.click()}
            >
              <Upload size={15} />
            </IconAction>
            <input
              ref={importInput}
              hidden
              type="file"
              accept="application/json,.json"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (file === undefined) return;
                void file
                  .text()
                  .then((json) => {
                    const imported = parsePrintProfileJson(json);
                    replaceDraft(
                      imported.source === 'factory-preset'
                        ? asUserCopy(imported, strings.printProfile.importedSuffix)
                        : imported,
                      strings.printProfile.imported,
                    );
                  })
                  .catch((caught: unknown) =>
                    setError(strings.printProfile.operationFailed(errorMessage(caught))),
                  );
              }}
            />
            <IconAction
              label={strings.printProfile.exportJson}
              onClick={() => downloadProfile(draft)}
            >
              <Download size={15} />
            </IconAction>
            <IconAction
              label={strings.printProfile.deleteProfile}
              disabled={!savedDraft}
              onClick={() => void deleteSaved()}
            >
              <Trash2 size={15} />
            </IconAction>
          </div>
        </div>

        <div className="print-profile-body">
          {draft.exampleValueNotice && (
            <p className="profile-notice">{strings.printProfile.exampleNotice}</p>
          )}
          {error !== undefined && (
            <p className="profile-error" role="alert">
              {error}
            </p>
          )}
          {message !== undefined && (
            <p className="profile-message" role="status">
              {message}
            </p>
          )}

          <ProfileSection title={strings.printProfile.identity}>
            <TextField
              label={strings.printProfile.profileName}
              value={draft.name}
              onChange={(name) => update((profile) => ({ ...profile, name }))}
            />
            <TextField
              label={strings.printProfile.manufacturer}
              value={draft.printer.manufacturer}
              onChange={(manufacturer) =>
                update((profile) => ({ ...profile, printer: { ...profile.printer, manufacturer } }))
              }
            />
            <TextField
              label={strings.printProfile.model}
              value={draft.printer.model}
              onChange={(model) =>
                update((profile) => ({ ...profile, printer: { ...profile.printer, model } }))
              }
            />
          </ProfileSection>

          <ProfileSection title={strings.printProfile.paperAndFeed}>
            <SelectField
              label={strings.printProfile.paperPreset}
              value={paperPreset}
              onChange={(paperId) => {
                if (paperId === 'custom')
                  update((profile) => ({
                    ...profile,
                    paper: {
                      ...profile.paper,
                      id: `custom-paper-${profile.id}`,
                      name: strings.printProfile.customPaper,
                    },
                  }));
                else {
                  const paper = papers.find((candidate) => candidate.id === paperId);
                  if (paper !== undefined) update((profile) => ({ ...profile, paper }));
                }
              }}
              options={[
                ...papers.map((paper) => ({
                  value: paper.id,
                  label: `${paper.name} · ${paper.widthMm} × ${paper.heightMm} mm`,
                })),
                { value: 'custom', label: strings.printProfile.customPaper },
              ]}
            />
            <TextField
              label={strings.printProfile.paperName}
              value={draft.paper.name}
              onChange={(name) =>
                update((profile) => ({
                  ...profile,
                  paper: { ...profile.paper, id: `custom-paper-${profile.id}`, name },
                }))
              }
            />
            <NumberField
              label={strings.printProfile.paperWidth}
              value={draft.paper.widthMm}
              min={0.1}
              suffix="mm"
              onChange={(widthMm) =>
                update((profile) => ({
                  ...profile,
                  paper: { ...profile.paper, id: `custom-paper-${profile.id}`, widthMm },
                }))
              }
            />
            <NumberField
              label={strings.printProfile.paperHeight}
              value={draft.paper.heightMm}
              min={0.1}
              suffix="mm"
              onChange={(heightMm) =>
                update((profile) => ({
                  ...profile,
                  paper: { ...profile.paper, id: `custom-paper-${profile.id}`, heightMm },
                }))
              }
            />
            <SelectField
              label={strings.printProfile.orientation}
              value={draft.orientation}
              onChange={(orientation) =>
                update((profile) => ({
                  ...profile,
                  orientation: orientation as PrintConditionProfile['orientation'],
                }))
              }
              options={[
                { value: 'portrait', label: strings.printProfile.portrait },
                { value: 'landscape', label: strings.printProfile.landscape },
              ]}
            />
            <SelectField
              label={strings.printProfile.feedEdge}
              value={draft.condition.feedEdge}
              onChange={(feedEdge) =>
                update((profile) => ({
                  ...profile,
                  condition: { ...profile.condition, feedEdge: feedEdge as 'short' | 'long' },
                }))
              }
              options={[
                { value: 'short', label: strings.printProfile.shortEdge },
                { value: 'long', label: strings.printProfile.longEdge },
              ]}
            />
            <TextField
              label={strings.printProfile.feedSource}
              value={draft.condition.feedSource ?? ''}
              onChange={(feedSource) =>
                update((profile) => ({
                  ...profile,
                  condition: { ...profile.condition, feedSource: feedSource || undefined },
                }))
              }
            />
            <TextField
              label={strings.printProfile.mediaClass}
              value={draft.condition.mediaClass ?? ''}
              onChange={(mediaClass) =>
                update((profile) => ({
                  ...profile,
                  condition: { ...profile.condition, mediaClass: mediaClass || undefined },
                }))
              }
            />
            <CheckField
              label={strings.printProfile.duplex}
              checked={draft.condition.duplex}
              onChange={(duplex) =>
                update((profile) => ({ ...profile, condition: { ...profile.condition, duplex } }))
              }
            />
            <CheckField
              label={strings.printProfile.borderless}
              checked={draft.condition.borderless}
              onChange={(borderless) =>
                update((profile) => ({
                  ...profile,
                  condition: { ...profile.condition, borderless },
                }))
              }
            />
          </ProfileSection>

          <InsetSection
            title={strings.printProfile.hardInsets}
            values={draft.hardInsetsFeedRelativeMm}
            labels={feedInsetLabels()}
            onChange={(key, value) =>
              update((profile) => {
                const qualityInsets = profile.qualityInsetsFeedRelativeMm;
                return {
                  ...profile,
                  hardInsetsFeedRelativeMm: { ...profile.hardInsetsFeedRelativeMm, [key]: value },
                  qualityInsetsFeedRelativeMm:
                    qualityInsets === undefined
                      ? undefined
                      : { ...qualityInsets, [key]: Math.max(qualityInsets[key], value) },
                };
              })
            }
          />

          <ProfileSection title={strings.printProfile.qualityInsets}>
            <CheckField
              label={strings.printProfile.enableQualityInsets}
              checked={draft.qualityInsetsFeedRelativeMm !== undefined}
              onChange={(enabled) =>
                update((profile) => ({
                  ...profile,
                  qualityInsetsFeedRelativeMm: enabled
                    ? { ...profile.hardInsetsFeedRelativeMm }
                    : undefined,
                }))
              }
            />
            {draft.qualityInsetsFeedRelativeMm !== undefined && (
              <InsetFields
                values={draft.qualityInsetsFeedRelativeMm}
                labels={feedInsetLabels()}
                onChange={(key, value) =>
                  update((profile) => ({
                    ...profile,
                    qualityInsetsFeedRelativeMm: {
                      ...profile.qualityInsetsFeedRelativeMm!,
                      [key]: value,
                    },
                  }))
                }
              />
            )}
          </ProfileSection>

          <InsetSection
            title={strings.printProfile.userSafety}
            values={draft.userSafetyInsetsMm}
            labels={pageInsetLabels()}
            onChange={(key, value) =>
              update((profile) => ({
                ...profile,
                userSafetyInsetsMm: { ...profile.userSafetyInsetsMm, [key]: value },
              }))
            }
          />

          <ProfileSection title={strings.printProfile.calibration}>
            <NumberField
              label={strings.printProfile.offsetX}
              value={draft.calibration.offsetX}
              suffix="mm"
              onChange={(offsetX) =>
                update((profile) => ({
                  ...profile,
                  calibration: { ...profile.calibration, offsetX },
                }))
              }
            />
            <NumberField
              label={strings.printProfile.offsetY}
              value={draft.calibration.offsetY}
              suffix="mm"
              onChange={(offsetY) =>
                update((profile) => ({
                  ...profile,
                  calibration: { ...profile.calibration, offsetY },
                }))
              }
            />
            <NumberField
              label={strings.printProfile.scaleX}
              value={draft.calibration.scaleX ?? 1}
              min={0.000001}
              step={0.0001}
              onChange={(scaleX) =>
                update((profile) => ({
                  ...profile,
                  calibration: { ...profile.calibration, scaleX },
                }))
              }
            />
            <NumberField
              label={strings.printProfile.scaleY}
              value={draft.calibration.scaleY ?? 1}
              min={0.000001}
              step={0.0001}
              onChange={(scaleY) =>
                update((profile) => ({
                  ...profile,
                  calibration: { ...profile.calibration, scaleY },
                }))
              }
            />
            <div className="calibration-sheet-action">
              <div>
                <strong>{strings.printProfile.calibrationSheet}</strong>
                <span>{strings.printProfile.calibrationSheetHint}</span>
              </div>
              <button
                type="button"
                className="secondary-button"
                disabled={calibrationGenerating}
                onClick={() => void downloadCalibration()}
              >
                <Ruler size={15} />
                {calibrationGenerating
                  ? strings.printProfile.calibrationSheetGenerating
                  : strings.printProfile.downloadCalibrationSheet}
              </button>
            </div>
          </ProfileSection>

          <ProfileSection title={strings.printProfile.workflow}>
            <SelectField
              label={strings.printProfile.application}
              value={draft.workflow.application}
              onChange={(application) =>
                update((profile) => ({
                  ...profile,
                  workflow: {
                    ...profile.workflow,
                    application: application as PrintConditionProfile['workflow']['application'],
                  },
                }))
              }
              options={(
                ['epson-print-layout', 'epson-driver', 'canon-driver', 'fiery', 'generic'] as const
              ).map((value) => ({
                value,
                label: strings.printProfile.applicationOptions[value],
              }))}
            />
            <TextField
              label={strings.printProfile.controller}
              value={draft.workflow.controller ?? ''}
              onChange={(controller) =>
                update((profile) => ({
                  ...profile,
                  workflow: { ...profile.workflow, controller: controller || undefined },
                }))
              }
            />
            <SelectField
              label={strings.printProfile.outputCanvas}
              value={draft.outputRecipe.canvas}
              onChange={(canvas) =>
                update((profile) => ({
                  ...profile,
                  outputRecipe: {
                    ...profile.outputRecipe,
                    canvas: canvas as PrintConditionProfile['outputRecipe']['canvas'],
                  },
                }))
              }
              options={[
                {
                  value: 'printable-area-raster',
                  label: strings.printProfile.outputCanvasOptions['printable-area-raster'],
                },
                {
                  value: 'full-sheet-pdf',
                  label: strings.printProfile.outputCanvasOptions['full-sheet-pdf'],
                },
              ]}
            />
            <SelectField
              label={strings.printProfile.downstreamScaling}
              value={draft.outputRecipe.downstreamScaling}
              onChange={(downstreamScaling) =>
                update((profile) => ({
                  ...profile,
                  outputRecipe: {
                    ...profile.outputRecipe,
                    downstreamScaling:
                      downstreamScaling as PrintConditionProfile['outputRecipe']['downstreamScaling'],
                  },
                }))
              }
              options={(['fit-printable-area', 'actual-size', 'none'] as const).map((value) => ({
                value,
                label: strings.printProfile.downstreamScalingOptions[value],
              }))}
            />
          </ProfileSection>

          <section className="profile-derived" aria-label={strings.printProfile.printable}>
            <span>{strings.printProfile.printable}</span>
            <strong>
              {printable === undefined
                ? '—'
                : `${printable.width} × ${printable.height} mm · X ${printable.x} / Y ${printable.y}`}
            </strong>
            <span>{strings.printProfile.pageInsets}</span>
            <strong>
              {pageInsets === undefined
                ? '—'
                : `${pageInsets.top} / ${pageInsets.right} / ${pageInsets.bottom} / ${pageInsets.left} mm`}
            </strong>
          </section>
        </div>

        <footer className="dialog-actions profile-dialog-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            {strings.printProfile.cancel}
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              const valid = validate();
              if (valid !== undefined) {
                setDraft(valid);
                onApply(valid);
              }
            }}
          >
            {strings.printProfile.apply}
          </button>
          <button type="button" className="primary-button" onClick={() => void persistMeasured()}>
            <Save size={15} />
            {strings.printProfile.saveMeasured}
          </button>
        </footer>
      </section>
    </div>
  );
}

function IconAction({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}

function ProfileSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="profile-section">
      <legend>{title}</legend>
      <div className="profile-field-grid">{children}</div>
    </fieldset>
  );
}

function TextField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="profile-field">
      <span>{label}</span>
      <input
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
    </label>
  );
}

function NumberField({
  label,
  value,
  min,
  step = 0.1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (input.current !== null) input.current.value = String(value);
  }, [value]);

  const commit = (element: HTMLInputElement) => {
    const next = Number(element.value);
    if (
      element.value.trim() !== '' &&
      Number.isFinite(next) &&
      (min === undefined || next >= min)
    ) {
      onChange(next);
      element.value = String(next);
    } else {
      element.value = String(value);
    }
  };

  return (
    <label className="profile-field">
      <span>{label}</span>
      <span>
        <input
          ref={input}
          aria-label={label}
          type="number"
          defaultValue={value}
          min={min}
          step={step}
          onBlur={(event) => commit(event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              commit(event.currentTarget);
            }
          }}
        />
        {suffix !== undefined && <small>{suffix}</small>}
      </span>
    </label>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="profile-field">
      <span>{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="profile-check">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

function InsetSection<T extends string>({
  title,
  values,
  labels,
  onChange,
}: {
  title: string;
  values: Record<T, number>;
  labels: Record<T, string>;
  onChange: (key: T, value: number) => void;
}) {
  return (
    <ProfileSection title={title}>
      <InsetFields values={values} labels={labels} onChange={onChange} />
    </ProfileSection>
  );
}

function InsetFields<T extends string>({
  values,
  labels,
  onChange,
}: {
  values: Record<T, number>;
  labels: Record<T, string>;
  onChange: (key: T, value: number) => void;
}) {
  return (
    <>
      {(Object.keys(values) as T[]).map((key) => (
        <NumberField
          key={key}
          label={labels[key]}
          value={values[key]}
          min={0}
          suffix="mm"
          onChange={(value) => onChange(key, value)}
        />
      ))}
    </>
  );
}

const feedInsetLabels = (): Record<FeedInsetKey, string> => ({
  leading: strings.printProfile.leading,
  trailing: strings.printProfile.trailing,
  crossLeft: strings.printProfile.crossLeft,
  crossRight: strings.printProfile.crossRight,
});
const pageInsetLabels = (): Record<PageInsetKey, string> => ({
  top: strings.printProfile.top,
  right: strings.printProfile.right,
  bottom: strings.printProfile.bottom,
  left: strings.printProfile.left,
});
