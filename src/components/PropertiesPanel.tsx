import { useState } from 'react';
import { ChevronDown, Copy, Cpu, Info, RotateCcw, RotateCw, Settings2, X } from 'lucide-react';
import type { ImagePlacementControls } from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';
import type { InsetsMm } from '@/domain/common';
import type { CropMarkSpec } from '@/domain/layout';
import type { NormalizedCrop, ProductItem, ProjectDocument } from '@/domain/project';
import { getImpositionAvailableBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { classifyEffectivePpi } from '@/geometry/effective-ppi';
import {
  calculatePlacementEffectivePpi,
  resolveProductImagePlacement,
} from '@/geometry/image-placement';
import { updateNormalizedCropField } from '@/editor/crop-geometry';
import { EngineDiagnostics } from './EngineDiagnostics';
import { CropMarkProperties } from './CropMarkProperties';
import { ColorProfileResources } from './ColorProfileResources';

type PropertyTab = 'page' | 'item' | 'export';

export interface PropertiesPanelProps {
  open: boolean;
  drawer: boolean;
  project: ProjectDocument;
  selectedItem?: ProductItem;
  onChangeItemRect: (item: ProductItem, next: ProductItem['trimBoxMm']) => void;
  onChangeItemAspectRatioLocked: (itemId: string, locked: boolean) => void;
  onChangeItemLocked: (itemId: string, locked: boolean) => void;
  onDuplicateItem: (itemId: string) => void;
  onRotateItem: (itemId: string) => void;
  onChangeItemBleed: (itemId: string, insets: InsetsMm) => void;
  onChangeItemSafe: (itemId: string, insets: InsetsMm) => void;
  onChangeItemAsset: (itemId: string, assetId: string | undefined) => void;
  onChangeImagePlacement: (itemId: string, patch: Partial<ImagePlacementControls>) => void;
  onChangeImageCrop: (itemId: string, crop: NormalizedCrop) => void;
  onChangeCropMarks: (spec: CropMarkSpec) => void;
  onChangeProjectName: (name: string) => void;
  onChangeImpositionInsets: (insets: InsetsMm) => void;
  onEditPrintProfile: () => void;
  onBeginImageEdit: () => void;
  onCommitImageEdit: () => void;
  relinkingProfileId: string | undefined;
  onRelinkProfile: (profileId: string, file: File) => void;
  profileImporting: boolean;
  onImportProfile: (file: File) => void;
  onCancelProfileImport: () => void;
  onClose: () => void;
}

export function PropertiesPanel({
  open,
  drawer,
  project,
  selectedItem,
  onChangeItemRect,
  onChangeItemAspectRatioLocked,
  onChangeItemLocked,
  onDuplicateItem,
  onRotateItem,
  onChangeItemBleed,
  onChangeItemSafe,
  onChangeItemAsset,
  onChangeImagePlacement,
  onChangeImageCrop,
  onChangeCropMarks,
  onChangeProjectName,
  onChangeImpositionInsets,
  onEditPrintProfile,
  onBeginImageEdit,
  onCommitImageEdit,
  relinkingProfileId,
  onRelinkProfile,
  profileImporting,
  onImportProfile,
  onCancelProfileImport,
  onClose,
}: PropertiesPanelProps) {
  const [tab, setTab] = useState<PropertyTab>('page');
  const [engineOpen, setEngineOpen] = useState(false);
  const tabs: Array<{ id: PropertyTab; label: string }> = [
    { id: 'page', label: strings.properties.pageTab },
    { id: 'item', label: strings.properties.itemTab },
    { id: 'export', label: strings.properties.exportTab },
  ];

  return (
    <aside
      className="side-panel properties-panel"
      data-open={open}
      aria-hidden={drawer && !open}
      inert={drawer && !open ? true : undefined}
      role="region"
      aria-label={strings.properties.title}
    >
      <div className="panel-chrome">
        <h2>{strings.properties.title}</h2>
        <button
          className="panel-close"
          type="button"
          aria-label={strings.properties.close}
          title={strings.properties.close}
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>
      <div className="property-tabs" role="tablist" aria-label={strings.properties.title}>
        {tabs.map(({ id, label }) => (
          <button
            id={`property-tab-${id}`}
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            aria-controls={`property-panel-${id}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        className="property-content"
        id={`property-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`property-tab-${tab}`}
      >
        {tab === 'page' && (
          <PageProperties
            project={project}
            onChangeProjectName={onChangeProjectName}
            onChangeCropMarks={onChangeCropMarks}
            onChangeImpositionInsets={onChangeImpositionInsets}
            onEditPrintProfile={onEditPrintProfile}
          />
        )}
        {tab === 'item' &&
          (selectedItem === undefined ? (
            <div className="property-empty">
              <Info size={22} />
              <strong>{strings.properties.selectedNone}</strong>
              <p>{strings.properties.selectedHint}</p>
            </div>
          ) : (
            <ItemProperties
              project={project}
              item={selectedItem}
              onChangeRect={onChangeItemRect}
              onChangeAspectRatioLocked={onChangeItemAspectRatioLocked}
              onChangeLocked={onChangeItemLocked}
              onDuplicate={onDuplicateItem}
              onRotate={onRotateItem}
              onChangeBleed={onChangeItemBleed}
              onChangeSafe={onChangeItemSafe}
              onChangeItemAsset={onChangeItemAsset}
              onChangeImagePlacement={onChangeImagePlacement}
              onChangeImageCrop={onChangeImageCrop}
              onBeginImageEdit={onBeginImageEdit}
              onCommitImageEdit={onCommitImageEdit}
            />
          ))}
        {tab === 'export' && (
          <ExportProperties
            project={project}
            relinkingProfileId={relinkingProfileId}
            onRelinkProfile={onRelinkProfile}
            profileImporting={profileImporting}
            onImportProfile={onImportProfile}
            onCancelProfileImport={onCancelProfileImport}
          />
        )}
      </div>
      <button
        className="engine-summary"
        type="button"
        aria-expanded={engineOpen}
        aria-label={
          engineOpen ? strings.properties.engineCollapse : strings.properties.engineExpand
        }
        onClick={() => setEngineOpen((current) => !current)}
      >
        <Cpu size={17} />
        <span>
          <strong>{strings.properties.engineTitle}</strong>
          <small>{strings.properties.engineReady}</small>
        </span>
        <ChevronDown className="engine-chevron" size={15} />
      </button>
      {engineOpen && <EngineDiagnostics />}
    </aside>
  );
}

function PageProperties({
  project,
  onChangeProjectName,
  onChangeCropMarks,
  onChangeImpositionInsets,
  onEditPrintProfile,
}: {
  project: ProjectDocument;
  onChangeProjectName: (name: string) => void;
  onChangeCropMarks: (spec: CropMarkSpec) => void;
  onChangeImpositionInsets: (insets: InsetsMm) => void;
  onEditPrintProfile: () => void;
}) {
  const printable = getPrintableBoxMm(project.printProfile);
  const impositionAvailable = getImpositionAvailableBoxMm(project);
  const paper = project.printProfile.paper;
  return (
    <>
      <section className="property-section">
        <h3>{strings.properties.project}</h3>
        <label className="field-stack">
          <span>{strings.properties.projectName}</span>
          <input
            key={`${project.id}-${project.name}`}
            aria-label={strings.properties.projectName}
            type="text"
            maxLength={120}
            defaultValue={project.name}
            onBlur={(event) => {
              const name = event.currentTarget.value.trim();
              if (name.length === 0) {
                event.currentTarget.value = project.name;
                return;
              }
              onChangeProjectName(name);
            }}
          />
        </label>
      </section>
      <section className="property-section">
        <h3>{strings.properties.printCondition}</h3>
        <div className="property-profile-control">
          <div>
            <span>{strings.properties.currentProfile}</span>
            <strong>{project.printProfile.name}</strong>
          </div>
          <button type="button" onClick={onEditPrintProfile}>
            <Settings2 size={14} />
            {strings.properties.editPrintCondition}
          </button>
        </div>
        {project.printProfile.exampleValueNotice && (
          <p className="notice-text">
            <Info size={14} />
            {strings.properties.exampleNotice}
          </p>
        )}
      </section>
      <section className="property-section property-grid">
        <DataField
          label={strings.properties.paperSize}
          value={`${paper.name} · ${paper.widthMm} × ${paper.heightMm} mm`}
        />
        <DataField
          label={strings.properties.orientation}
          value={
            project.printProfile.orientation === 'portrait'
              ? strings.properties.portrait
              : strings.printProfile.landscape
          }
        />
        <DataField
          label={strings.properties.printableSize}
          value={`${printable.width} × ${printable.height} mm`}
        />
        <DataField
          label={strings.properties.hardInsets}
          value={`${printable.y} / ${paper.widthMm - printable.x - printable.width} / ${paper.heightMm - printable.y - printable.height} / ${printable.x} mm`}
        />
      </section>
      <section className="property-section product-insets-section">
        <h3>{strings.properties.impositionInsets}</h3>
        <InsetEditor
          key={`imposition-${project.id}`}
          label={strings.properties.impositionInsets}
          insets={project.impositionInsetsMm}
          limitsMm={{ width: impositionAvailable.width, height: impositionAvailable.height }}
          disabled={false}
          onChange={onChangeImpositionInsets}
        />
      </section>
      <CropMarkProperties project={project} onChange={onChangeCropMarks} />
    </>
  );
}

const decimal = (value: number) => Number(value.toFixed(2)).toString();

const resolveImageMetrics = (
  project: ProjectDocument,
  item: ProductItem,
  asset: ProjectDocument['assets'][number] | undefined,
) => {
  if (item.placement === undefined || asset === undefined) return {};
  try {
    return {
      resolved: resolveProductImagePlacement(item, asset, { targetPpi: project.export.ppi }),
    };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
};

function ItemProperties({
  project,
  item,
  onChangeRect,
  onChangeAspectRatioLocked,
  onChangeLocked,
  onDuplicate,
  onRotate,
  onChangeBleed,
  onChangeSafe,
  onChangeItemAsset,
  onChangeImagePlacement,
  onChangeImageCrop,
  onBeginImageEdit,
  onCommitImageEdit,
}: {
  project: ProjectDocument;
  item: ProductItem;
  onChangeRect: (item: ProductItem, next: ProductItem['trimBoxMm']) => void;
  onChangeAspectRatioLocked: (itemId: string, locked: boolean) => void;
  onChangeLocked: (itemId: string, locked: boolean) => void;
  onDuplicate: (itemId: string) => void;
  onRotate: (itemId: string) => void;
  onChangeBleed: (itemId: string, insets: InsetsMm) => void;
  onChangeSafe: (itemId: string, insets: InsetsMm) => void;
  onChangeItemAsset: (itemId: string, assetId: string | undefined) => void;
  onChangeImagePlacement: (itemId: string, patch: Partial<ImagePlacementControls>) => void;
  onChangeImageCrop: (itemId: string, crop: NormalizedCrop) => void;
  onBeginImageEdit: () => void;
  onCommitImageEdit: () => void;
}) {
  const fields = [
    ['x', strings.properties.x],
    ['y', strings.properties.y],
    ['width', strings.properties.width],
    ['height', strings.properties.height],
  ] as const;
  const placement = item.placement;
  const changeRectField = (field: (typeof fields)[number][0], value: number) => {
    const next = { ...item.trimBoxMm, [field]: value };
    if (item.aspectRatioLocked && (field === 'width' || field === 'height')) {
      const ratio = item.trimBoxMm.width / item.trimBoxMm.height;
      if (field === 'width') next.height = value / ratio;
      else next.width = value * ratio;
    }
    onChangeRect(item, next);
  };
  const asset = project.assets.find((candidate) => candidate.id === placement?.assetId);
  const metrics = resolveImageMetrics(project, item, asset);
  const resolved = metrics.resolved;
  const effectivePpi = resolved && calculatePlacementEffectivePpi(resolved);
  const ppiQuality = effectivePpi && classifyEffectivePpi(effectivePpi, project.ppiThresholds);
  const qualityLabel =
    ppiQuality === 'high'
      ? strings.properties.ppiHigh
      : ppiQuality === 'normal'
        ? strings.properties.ppiNormal
        : ppiQuality === 'low'
          ? strings.properties.ppiLow
          : strings.properties.ppiWarning;
  const commitCrop = (field: keyof NormalizedCrop, percent: number) => {
    if (placement === undefined || !Number.isFinite(percent)) return;
    const crop = updateNormalizedCropField(
      placement.crop,
      field,
      percent / 100,
      placement.cropAspectRatioLocked ?? false,
    );
    onChangeImageCrop(item.id, crop);
  };
  return (
    <>
      <section className="property-section">
        <h3>{strings.properties.positionAndSize}</h3>
        <div className="numeric-field-grid">
          {fields.map(([field, label]) => (
            <label className="numeric-field" key={`${item.id}-${field}`}>
              <span>{label}</span>
              <span>
                <input
                  key={`${item.id}-${field}-${item.trimBoxMm[field]}`}
                  aria-label={label}
                  type="number"
                  disabled={item.locked}
                  step="0.1"
                  defaultValue={item.trimBoxMm[field]}
                  onBlur={(event) => {
                    const value = event.currentTarget.valueAsNumber;
                    if (Number.isFinite(value) && (field === 'x' || field === 'y' || value > 0)) {
                      changeRectField(field, value);
                    }
                  }}
                />
                <small>{strings.properties.millimetres}</small>
              </span>
            </label>
          ))}
        </div>
        <div className="item-geometry-actions">
          <label>
            <input
              type="checkbox"
              checked={item.aspectRatioLocked}
              onChange={(event) => onChangeAspectRatioLocked(item.id, event.currentTarget.checked)}
            />
            {strings.properties.aspectRatioLocked}
          </label>
          <label>
            <input
              type="checkbox"
              checked={item.locked}
              onChange={(event) => onChangeLocked(item.id, event.currentTarget.checked)}
            />
            {strings.properties.locked}
          </label>
          <button
            type="button"
            disabled={item.locked}
            aria-label={strings.properties.duplicateProduct}
            title={strings.properties.duplicateProduct}
            onClick={() => onDuplicate(item.id)}
          >
            <Copy size={14} />
            {strings.properties.duplicateProduct}
          </button>
          <button
            type="button"
            disabled={item.locked}
            aria-label={strings.properties.rotateProduct}
            title={strings.properties.rotateProduct}
            onClick={() => onRotate(item.id)}
          >
            <RotateCw size={14} />
            {strings.properties.rotateProduct}
          </button>
        </div>
      </section>
      <section className="property-section product-insets-section">
        <h3>{strings.properties.productionInsets}</h3>
        <div className="inset-editors">
          <InsetEditor
            key={`${item.id}-bleed`}
            label={strings.properties.bleedInsets}
            insets={item.bleedInsetsMm}
            disabled={item.locked}
            onChange={(insets) => onChangeBleed(item.id, insets)}
          />
          <InsetEditor
            key={`${item.id}-safe`}
            label={strings.properties.safeInsets}
            insets={item.safeInsetsMm}
            limitsMm={{ width: item.trimBoxMm.width, height: item.trimBoxMm.height }}
            disabled={item.locked}
            onChange={(insets) => onChangeSafe(item.id, insets)}
          />
        </div>
      </section>
      <section className="property-section image-resource-section">
        <h3>{strings.properties.imagePlacement}</h3>
        <label className="field-stack">
          <span>{strings.properties.imageResource}</span>
          <select
            aria-label={strings.properties.imageResource}
            value={placement?.assetId ?? ''}
            onChange={(event) => onChangeItemAsset(item.id, event.currentTarget.value || undefined)}
          >
            <option value="">{strings.properties.blankResource}</option>
            {project.assets
              .filter((candidate) => candidate.relinkState === 'linked')
              .map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
          </select>
        </label>
      </section>
      {placement !== undefined && (
        <>
          <section className="property-section image-controls">
            <h3>{strings.properties.imageTransform}</h3>
            <div className="image-select-grid">
              <label className="field-stack">
                <span>{strings.properties.fitMode}</span>
                <select
                  aria-label={strings.properties.fitMode}
                  value={placement.fitMode}
                  onChange={(event) =>
                    onChangeImagePlacement(item.id, {
                      fitMode: event.currentTarget.value as ImagePlacementControls['fitMode'],
                    })
                  }
                >
                  <option value="contain">{strings.properties.fitContain}</option>
                  <option value="cover">{strings.properties.fitCover}</option>
                  <option value="stretch">{strings.properties.fitStretch}</option>
                  <option value="pixel-100">{strings.properties.fitPixel}</option>
                  <option value="physical-size">{strings.properties.fitPhysical}</option>
                </select>
              </label>
              <label className="field-stack">
                <span>{strings.properties.bleedMode}</span>
                <select
                  aria-label={strings.properties.bleedMode}
                  value={placement.bleedMode}
                  onChange={(event) =>
                    onChangeImagePlacement(item.id, {
                      bleedMode: event.currentTarget.value as ImagePlacementControls['bleedMode'],
                    })
                  }
                >
                  <option value="fill">{strings.properties.bleedFill}</option>
                  <option value="trim-only">{strings.properties.bleedTrimOnly}</option>
                </select>
              </label>
              <AlignmentSelect
                label={strings.properties.horizontalAlignment}
                value={placement.alignment.horizontal}
                onChange={(horizontal) =>
                  onChangeImagePlacement(item.id, {
                    alignment: { ...placement.alignment, horizontal },
                  })
                }
              />
              <AlignmentSelect
                label={strings.properties.verticalAlignment}
                value={placement.alignment.vertical}
                onChange={(vertical) =>
                  onChangeImagePlacement(item.id, {
                    alignment: { ...placement.alignment, vertical },
                  })
                }
              />
            </div>
            <RangeControl
              label={strings.properties.zoom}
              value={placement.zoom}
              minimum={0.1}
              maximum={4}
              step={0.01}
              suffix="×"
              onBegin={onBeginImageEdit}
              onCommit={onCommitImageEdit}
              onChange={(zoom) => onChangeImagePlacement(item.id, { zoom })}
            />
            <div className="numeric-field-grid">
              {(
                [
                  ['offsetX', strings.properties.offsetX],
                  ['offsetY', strings.properties.offsetY],
                ] as const
              ).map(([field, label]) => (
                <label className="numeric-field" key={field}>
                  <span>{label}</span>
                  <span>
                    <input
                      key={`${item.id}-${field}-${placement[field]}`}
                      aria-label={label}
                      type="number"
                      step="0.1"
                      defaultValue={placement[field]}
                      onBlur={(event) => {
                        const value = event.currentTarget.valueAsNumber;
                        if (Number.isFinite(value))
                          onChangeImagePlacement(item.id, { [field]: value });
                      }}
                    />
                    <small>mm</small>
                  </span>
                </label>
              ))}
            </div>
            <label className="field-stack">
              <span>{strings.properties.rotation}</span>
              <select
                aria-label={strings.properties.rotation}
                value={placement.rotationDeg}
                onChange={(event) =>
                  onChangeImagePlacement(item.id, {
                    rotationDeg: Number(event.currentTarget.value) as 0 | 90 | 180 | 270,
                  })
                }
              >
                <option value="0">0°</option>
                <option value="90">90°</option>
                <option value="180">180°</option>
                <option value="270">270°</option>
              </select>
            </label>
            <RangeControl
              label={strings.properties.opacity}
              value={placement.opacity}
              minimum={0}
              maximum={1}
              step={0.01}
              suffix=""
              onBegin={onBeginImageEdit}
              onCommit={onCommitImageEdit}
              onChange={(opacity) => onChangeImagePlacement(item.id, { opacity })}
            />
          </section>
          <section className="property-section">
            <h3>{strings.properties.cropWindow}</h3>
            <div className="item-geometry-actions">
              <label>
                <input
                  type="checkbox"
                  checked={placement.cropAspectRatioLocked ?? false}
                  onChange={(event) =>
                    onChangeImagePlacement(item.id, {
                      cropAspectRatioLocked: event.currentTarget.checked,
                    })
                  }
                />
                {strings.properties.cropAspectRatioLocked}
              </label>
              <button
                type="button"
                aria-label={strings.properties.resetCrop}
                title={strings.properties.resetCrop}
                onClick={() => onChangeImageCrop(item.id, { x: 0, y: 0, width: 1, height: 1 })}
              >
                <RotateCcw size={14} />
                {strings.properties.resetCrop}
              </button>
            </div>
            <div className="numeric-field-grid">
              {(
                [
                  ['x', strings.properties.cropX],
                  ['y', strings.properties.cropY],
                  ['width', strings.properties.cropWidth],
                  ['height', strings.properties.cropHeight],
                ] as const
              ).map(([field, label]) => (
                <label className="numeric-field" key={field}>
                  <span>{label}</span>
                  <span>
                    <input
                      key={`${item.id}-crop-${field}-${placement.crop[field]}`}
                      aria-label={label}
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      defaultValue={decimal(placement.crop[field] * 100)}
                      onBlur={(event) => commitCrop(field, event.currentTarget.valueAsNumber)}
                    />
                    <small>%</small>
                  </span>
                </label>
              ))}
            </div>
          </section>
          {metrics.error !== undefined && (
            <p className="notice-text image-setting-error" role="alert">
              <Info size={14} />
              {strings.properties.imageResolveError(metrics.error)}
            </p>
          )}
          {asset !== undefined && resolved !== undefined && effectivePpi !== undefined && (
            <section className="property-section property-grid image-quality">
              <h3>{strings.properties.imageQuality}</h3>
              <DataField
                label={strings.properties.sourcePixels}
                value={`${asset.widthPx} × ${asset.heightPx} px`}
              />
              <DataField
                label={strings.properties.usedPixels}
                value={`${Math.round(resolved.usedSourceWidthPx)} × ${Math.round(resolved.usedSourceHeightPx)} px`}
              />
              <DataField
                label={strings.properties.placedSize}
                value={`${decimal(resolved.destinationRectMm.width)} × ${decimal(resolved.destinationRectMm.height)} mm`}
              />
              <DataField
                label={strings.properties.effectivePpi}
                value={`${decimal(effectivePpi.x)} × ${decimal(effectivePpi.y)} PPI · ${qualityLabel}`}
              />
            </section>
          )}
        </>
      )}
    </>
  );
}

type InsetSide = keyof InsetsMm;

const insetSides: ReadonlyArray<{ side: InsetSide; label: string }> = [
  { side: 'top', label: strings.properties.insetTop },
  { side: 'right', label: strings.properties.insetRight },
  { side: 'bottom', label: strings.properties.insetBottom },
  { side: 'left', label: strings.properties.insetLeft },
];

const uniformInsets = (insets: InsetsMm) =>
  insets.top === insets.right && insets.top === insets.bottom && insets.top === insets.left;

function InsetEditor({
  label,
  insets,
  limitsMm,
  disabled,
  onChange,
}: {
  label: string;
  insets: InsetsMm;
  limitsMm?: { width: number; height: number };
  disabled: boolean;
  onChange: (insets: InsetsMm) => void;
}) {
  const [linked, setLinked] = useState(() => uniformInsets(insets));
  const maximumFor = (side: InsetSide) => {
    if (limitsMm === undefined) return undefined;
    if (linked) return Math.min(limitsMm.width / 2, limitsMm.height / 2);
    if (side === 'top') return Math.max(0, limitsMm.height - insets.bottom);
    if (side === 'bottom') return Math.max(0, limitsMm.height - insets.top);
    if (side === 'right') return Math.max(0, limitsMm.width - insets.left);
    return Math.max(0, limitsMm.width - insets.right);
  };
  const commit = (side: InsetSide, element: HTMLInputElement) => {
    const value = element.valueAsNumber;
    const maximum = maximumFor(side);
    if (!Number.isFinite(value) || value < 0 || (maximum !== undefined && value > maximum)) {
      element.value = decimal(insets[side]);
      return;
    }
    onChange(
      linked
        ? { top: value, right: value, bottom: value, left: value }
        : { ...insets, [side]: value },
    );
  };

  return (
    <fieldset className="inset-editor">
      <legend>{label}</legend>
      <label className="inset-link-control">
        <input
          type="checkbox"
          checked={linked}
          disabled={disabled}
          onChange={(event) => setLinked(event.currentTarget.checked)}
        />
        {strings.properties.linkInsetSides(label)}
      </label>
      <div className="numeric-field-grid">
        {insetSides.map(({ side, label: sideLabel }) => {
          const maximum = maximumFor(side);
          return (
            <label className="numeric-field" key={side}>
              <span>{sideLabel}</span>
              <span>
                <input
                  key={`${side}-${insets[side]}`}
                  aria-label={strings.properties.insetSideLabel(label, sideLabel)}
                  type="number"
                  min="0"
                  {...(maximum !== undefined && { max: maximum })}
                  step="0.1"
                  disabled={disabled}
                  defaultValue={insets[side]}
                  onBlur={(event) => commit(side, event.currentTarget)}
                />
                <small>{strings.properties.millimetres}</small>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function AlignmentSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: 'start' | 'center' | 'end';
  onChange: (value: 'start' | 'center' | 'end') => void;
}) {
  return (
    <label className="field-stack">
      <span>{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value as 'start' | 'center' | 'end')}
      >
        <option value="start">{strings.properties.alignStart}</option>
        <option value="center">{strings.properties.alignCenter}</option>
        <option value="end">{strings.properties.alignEnd}</option>
      </select>
    </label>
  );
}

function RangeControl({
  label,
  value,
  minimum,
  maximum,
  step,
  suffix,
  onBegin,
  onCommit,
  onChange,
}: {
  label: string;
  value: number;
  minimum: number;
  maximum: number;
  step: number;
  suffix: string;
  onBegin: () => void;
  onCommit: () => void;
  onChange: (value: number) => void;
}) {
  return (
    <label className="range-control">
      <span>{label}</span>
      <span>
        <input
          aria-label={label}
          type="range"
          min={minimum}
          max={maximum}
          step={step}
          value={value}
          onFocus={onBegin}
          onBlur={onCommit}
          onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
        />
        <output>{`${decimal(value)}${suffix}`}</output>
      </span>
    </label>
  );
}

function ExportProperties({
  project,
  relinkingProfileId,
  onRelinkProfile,
  profileImporting,
  onImportProfile,
  onCancelProfileImport,
}: {
  project: ProjectDocument;
  relinkingProfileId: string | undefined;
  onRelinkProfile: (profileId: string, file: File) => void;
  profileImporting: boolean;
  onImportProfile: (file: File) => void;
  onCancelProfileImport: () => void;
}) {
  return (
    <>
      <section className="property-section property-grid">
        <DataField
          label={strings.properties.exportFormat}
          value={project.export.format.toUpperCase()}
        />
        <DataField label={strings.properties.exportPpi} value={String(project.export.ppi)} />
        <DataField
          label={strings.properties.outputPixels}
          value={strings.properties.outputPixelsInStatus}
        />
      </section>
      <ColorProfileResources
        profiles={project.profiles}
        relinkingProfileId={relinkingProfileId}
        importing={profileImporting}
        onRelink={onRelinkProfile}
        onImport={onImportProfile}
        onCancelImport={onCancelProfileImport}
      />
    </>
  );
}

function DataField({ label, value }: { label: string; value: string }) {
  return (
    <div className="data-field">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
