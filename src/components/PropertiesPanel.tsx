import { useState } from 'react';
import { ChevronDown, Cpu, Info, X } from 'lucide-react';
import { strings } from '@/app/i18n';
import { EngineDiagnostics } from './EngineDiagnostics';

type PropertyTab = 'page' | 'item' | 'export';

export function PropertiesPanel({
  open,
  drawer,
  onClose,
}: {
  open: boolean;
  drawer: boolean;
  onClose: () => void;
}) {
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
        {tab === 'page' && <PageProperties />}
        {tab === 'item' && (
          <div className="property-empty">
            <Info size={22} />
            <strong>{strings.properties.selectedNone}</strong>
            <p>{strings.properties.selectedHint}</p>
          </div>
        )}
        {tab === 'export' && <ExportProperties />}
      </div>
      <button
        className="engine-summary"
        type="button"
        aria-expanded={engineOpen}
        aria-label={
          engineOpen ? strings.properties.engineCollapse : strings.properties.engineExpand
        }
        onClick={() => setEngineOpen((open) => !open)}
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

function PageProperties() {
  return (
    <>
      <section className="property-section">
        <h3>{strings.properties.printCondition}</h3>
        <label className="field-stack">
          <span>{strings.properties.preset}</span>
          <select defaultValue="p708">
            <option value="p708">{strings.properties.p708}</option>
          </select>
        </label>
        <p className="notice-text">
          <Info size={14} />
          {strings.properties.exampleNotice}
        </p>
      </section>
      <section className="property-section property-grid">
        <DataField label={strings.properties.paperSize} value="A4 · 210 × 297 mm" />
        <DataField label={strings.properties.orientation} value={strings.properties.portrait} />
        <DataField label={strings.properties.printableSize} value="204 × 291 mm" />
        <DataField label={strings.properties.hardInsets} value="3 / 3 / 3 / 3 mm" />
        <DataField label={strings.properties.impositionInsets} value="0 / 0 / 0 / 0 mm" />
      </section>
    </>
  );
}

function ExportProperties() {
  return (
    <section className="property-section property-grid">
      <DataField label={strings.properties.exportFormat} value="JPEG" />
      <DataField label={strings.properties.exportPpi} value="600" />
      <DataField label={strings.properties.outputPixels} value="4819 × 6874 px" />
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
