import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { strings } from '@/app/i18n';
import { AssetPanel } from './AssetPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';

export function StudioShell() {
  const drawerLayout = useDrawerLayout();
  const [zoom, setZoom] = useState(1);
  const [assetPanelOpen, setAssetPanelOpen] = useState(false);
  const [propertiesPanelOpen, setPropertiesPanelOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);

  return (
    <div className="studio-shell">
      <header className="studio-titlebar">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            PS
          </span>
          <div>
            <h1>{strings.app.name}</h1>
            <p>{strings.app.subtitle}</p>
          </div>
        </div>
        <span className="privacy-badge">
          <ShieldCheck size={15} />
          {strings.app.localOnly}
        </span>
      </header>
      <Toolbar
        zoom={zoom}
        onZoomChange={setZoom}
        onToggleAssets={() => setAssetPanelOpen((open) => !open)}
        onToggleProperties={() => setPropertiesPanelOpen((open) => !open)}
      />
      <main className="studio-workspace" aria-label={strings.app.name}>
        <AssetPanel
          open={assetPanelOpen}
          drawer={drawerLayout}
          files={files}
          onFiles={(nextFiles) => setFiles((current) => [...current, ...nextFiles])}
          onClose={() => setAssetPanelOpen(false)}
        />
        <CanvasRegion zoom={zoom} />
        <PropertiesPanel
          open={propertiesPanelOpen}
          drawer={drawerLayout}
          onClose={() => setPropertiesPanelOpen(false)}
        />
      </main>
      <StatusBar />
    </div>
  );
}

function useDrawerLayout() {
  const query = '(max-width: 900px)';
  const [matches, setMatches] = useState(
    () => typeof window.matchMedia === 'function' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return matches;
}

function CanvasRegion({ zoom }: { zoom: number }) {
  const [layers, setLayers] = useState({ trim: true, bleed: true, safe: true, marks: true });
  const toggle = (layer: keyof typeof layers) =>
    setLayers((current) => ({ ...current, [layer]: !current[layer] }));

  return (
    <section className="canvas-region" role="region" aria-label={strings.canvas.title}>
      <div className="canvas-toolbar">
        <div>
          <strong>{strings.canvas.document}</strong>
          <span>210 × 297 mm</span>
        </div>
        <div className="layer-toggles" aria-label="显示边界">
          {(
            [
              ['trim', strings.canvas.toggleTrim],
              ['bleed', strings.canvas.toggleBleed],
              ['safe', strings.canvas.toggleSafe],
              ['marks', strings.canvas.toggleMarks],
            ] as const
          ).map(([id, label]) => (
            <label key={id}>
              <input type="checkbox" checked={layers[id]} onChange={() => toggle(id)} />
              {label}
            </label>
          ))}
        </div>
      </div>
      <div className="canvas-viewport">
        <div className="ruler ruler--horizontal" aria-hidden="true" />
        <div className="ruler ruler--vertical" aria-hidden="true" />
        <div className="paper-stage" style={{ '--canvas-zoom': zoom } as React.CSSProperties}>
          <svg
            className="paper-sheet"
            viewBox="0 0 210 297"
            role="img"
            aria-label={`${strings.canvas.paper} A4`}
          >
            <rect className="paper-box" x="0" y="0" width="210" height="297" />
            <rect className="quality-box" x="3" y="3" width="204" height="291" />
            <rect className="printable-box" x="3" y="3" width="204" height="291" />
            <rect className="imposition-box" x="3" y="3" width="204" height="291" />
          </svg>
          <div className="canvas-empty-state">
            <strong>{strings.canvas.emptyTitle}</strong>
            <span>{strings.canvas.emptyHint}</span>
          </div>
        </div>
        <div className="canvas-legend" aria-hidden="true">
          <span className="legend-printable">{strings.canvas.printable}</span>
          <span className="legend-imposition">{strings.canvas.imposition}</span>
        </div>
      </div>
    </section>
  );
}
