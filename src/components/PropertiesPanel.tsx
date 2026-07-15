import { useState } from 'react';
import { ChevronDown, Cpu, Info, X } from 'lucide-react';
import { strings } from '@/app/i18n';
import type { ProductItem, ProjectDocument } from '@/domain/project';
import { getPrintableBoxMm } from '@/geometry/boxes';
import { EngineDiagnostics } from './EngineDiagnostics';

type PropertyTab = 'page' | 'item' | 'export';

export interface PropertiesPanelProps {
  open: boolean;
  drawer: boolean;
  project: ProjectDocument;
  selectedItem?: ProductItem;
  onChangeItemRect: (item: ProductItem, next: ProductItem['trimBoxMm']) => void;
  onClose: () => void;
}

export function PropertiesPanel({
  open,
  drawer,
  project,
  selectedItem,
  onChangeItemRect,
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
        {tab === 'page' && <PageProperties project={project} />}
        {tab === 'item' &&
          (selectedItem === undefined ? (
            <div className="property-empty">
              <Info size={22} />
              <strong>{strings.properties.selectedNone}</strong>
              <p>{strings.properties.selectedHint}</p>
            </div>
          ) : (
            <ItemProperties item={selectedItem} onChangeRect={onChangeItemRect} />
          ))}
        {tab === 'export' && <ExportProperties project={project} />}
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

function PageProperties({ project }: { project: ProjectDocument }) {
  const printable = getPrintableBoxMm(project.printProfile);
  const paper = project.printProfile.paper;
  return (
    <>
      <section className="property-section">
        <h3>{strings.properties.printCondition}</h3>
        <label className="field-stack">
          <span>{strings.properties.preset}</span>
          <select value={project.printProfile.id} onChange={() => undefined}>
            <option value={project.printProfile.id}>{project.printProfile.name}</option>
          </select>
        </label>
        <p className="notice-text">
          <Info size={14} />
          {strings.properties.exampleNotice}
        </p>
      </section>
      <section className="property-section property-grid">
        <DataField
          label={strings.properties.paperSize}
          value={`${paper.name} · ${paper.widthMm} × ${paper.heightMm} mm`}
        />
        <DataField
          label={strings.properties.orientation}
          value={project.printProfile.orientation === 'portrait' ? '竖向' : '横向'}
        />
        <DataField
          label={strings.properties.printableSize}
          value={`${printable.width} × ${printable.height} mm`}
        />
        <DataField
          label={strings.properties.hardInsets}
          value={`${printable.y} / ${paper.widthMm - printable.x - printable.width} / ${paper.heightMm - printable.y - printable.height} / ${printable.x} mm`}
        />
        <DataField
          label={strings.properties.impositionInsets}
          value={Object.values(project.impositionInsetsMm).join(' / ') + ' mm'}
        />
      </section>
    </>
  );
}

function ItemProperties({
  item,
  onChangeRect,
}: {
  item: ProductItem;
  onChangeRect: (item: ProductItem, next: ProductItem['trimBoxMm']) => void;
}) {
  const fields = [
    ['x', strings.properties.x],
    ['y', strings.properties.y],
    ['width', strings.properties.width],
    ['height', strings.properties.height],
  ] as const;
  return (
    <section className="property-section">
      <h3>{strings.properties.positionAndSize}</h3>
      <div className="numeric-field-grid">
        {fields.map(([field, label]) => (
          <label className="numeric-field" key={`${item.id}-${field}`}>
            <span>{label}</span>
            <span>
              <input
                key={`${item.id}-${field}-${item.trimBoxMm[field]}`}
                type="number"
                step="0.1"
                defaultValue={item.trimBoxMm[field]}
                onBlur={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(value) && (field === 'x' || field === 'y' || value > 0)) {
                    onChangeRect(item, { ...item.trimBoxMm, [field]: value });
                  }
                }}
              />
              <small>{strings.properties.millimetres}</small>
            </span>
          </label>
        ))}
      </div>
      <DataField label={strings.properties.locked} value={item.locked ? '是' : '否'} />
    </section>
  );
}

function ExportProperties({ project }: { project: ProjectDocument }) {
  return (
    <section className="property-section property-grid">
      <DataField
        label={strings.properties.exportFormat}
        value={project.export.format.toUpperCase()}
      />
      <DataField label={strings.properties.exportPpi} value={String(project.export.ppi)} />
      <DataField label={strings.properties.outputPixels} value="见底部状态栏" />
    </section>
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
