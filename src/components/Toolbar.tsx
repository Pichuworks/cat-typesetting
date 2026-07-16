import {
  Download,
  FilePlus2,
  FileJson2,
  FolderOpen,
  HelpCircle,
  LayoutGrid,
  PanelLeft,
  PanelRight,
  Printer,
  Redo2,
  Save,
  Scan,
  Square,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useRef } from 'react';
import { strings } from '@/app/i18n';

interface ToolbarProps {
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  onZoomChange: (zoom: number) => void;
  onFitPage: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenLayout: () => void;
  onOpenPrintProfile: () => void;
  onToggleAssets: () => void;
  onToggleProperties: () => void;
  onExport: () => void;
  onOpenHelp: () => void;
  onNewProject: () => void;
  onOpenProject: (file: File) => void;
  onSaveProject: () => void;
  onSaveProjectJson: () => void;
  onCancelProjectFile: () => void;
  projectFileBusy: boolean;
  projectFileCancellable: boolean;
}

const IconButton = ({
  label,
  children,
  disabled = false,
  onClick,
}: {
  label: string;
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
}) => (
  <button
    className="tool-button"
    type="button"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
  >
    {children}
  </button>
);

export function Toolbar({
  zoom,
  canUndo,
  canRedo,
  onZoomChange,
  onFitPage,
  onUndo,
  onRedo,
  onOpenLayout,
  onOpenPrintProfile,
  onToggleAssets,
  onToggleProperties,
  onExport,
  onOpenHelp,
  onNewProject,
  onOpenProject,
  onSaveProject,
  onSaveProjectJson,
  onCancelProjectFile,
  projectFileBusy,
  projectFileCancellable,
}: ToolbarProps) {
  const packageInput = useRef<HTMLInputElement>(null);
  return (
    <div className="project-toolbar" role="toolbar" aria-label={strings.toolbar.label}>
      <div className="toolbar-group mobile-panel-tools">
        <button
          className="tool-button"
          type="button"
          aria-label={strings.toolbar.showAssets}
          title={strings.toolbar.showAssets}
          onClick={onToggleAssets}
        >
          <PanelLeft size={17} />
        </button>
        <button
          className="tool-button"
          type="button"
          aria-label={strings.toolbar.showProperties}
          title={strings.toolbar.showProperties}
          onClick={onToggleProperties}
        >
          <PanelRight size={17} />
        </button>
      </div>
      <div className="toolbar-group">
        <IconButton
          label={strings.toolbar.newProject}
          disabled={projectFileBusy}
          onClick={onNewProject}
        >
          <FilePlus2 size={17} />
        </IconButton>
        <IconButton
          label={strings.toolbar.openProject}
          disabled={projectFileBusy}
          onClick={() => packageInput.current?.click()}
        >
          <FolderOpen size={17} />
        </IconButton>
        <input
          ref={packageInput}
          hidden
          aria-label={strings.toolbar.chooseProjectFile}
          type="file"
          accept=".imposition.zip,.json,application/zip,application/json"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file !== undefined) onOpenProject(file);
            event.currentTarget.value = '';
          }}
        />
        {projectFileCancellable ? (
          <IconButton label={strings.toolbar.cancelProjectSave} onClick={onCancelProjectFile}>
            <Square size={15} fill="currentColor" />
          </IconButton>
        ) : (
          <IconButton
            label={strings.toolbar.saveProject}
            disabled={projectFileBusy}
            onClick={onSaveProject}
          >
            <Save size={17} />
          </IconButton>
        )}
        <IconButton
          label={strings.toolbar.saveProjectJson}
          disabled={projectFileBusy}
          onClick={onSaveProjectJson}
        >
          <FileJson2 size={17} />
        </IconButton>
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <div className="toolbar-group">
        <IconButton label={strings.toolbar.undo} disabled={!canUndo} onClick={onUndo}>
          <Undo2 size={17} />
        </IconButton>
        <IconButton label={strings.toolbar.redo} disabled={!canRedo} onClick={onRedo}>
          <Redo2 size={17} />
        </IconButton>
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <div className="toolbar-group toolbar-group--commands">
        <button className="command-button" type="button" onClick={onOpenPrintProfile}>
          <Printer size={16} />
          {strings.toolbar.printCondition}
        </button>
        <button className="command-button" type="button" onClick={onOpenLayout}>
          <LayoutGrid size={16} />
          {strings.toolbar.layout}
        </button>
      </div>
      <div className="toolbar-spacer" />
      <div className="zoom-control" aria-label={strings.toolbar.zoomControl}>
        <button
          type="button"
          aria-label={strings.toolbar.zoomOut}
          title={strings.toolbar.zoomOut}
          onClick={() => onZoomChange(Math.max(0.25, zoom - 0.1))}
        >
          <ZoomOut size={16} />
        </button>
        <output>{Math.round(zoom * 100)}%</output>
        <button
          type="button"
          aria-label={strings.toolbar.zoomIn}
          title={strings.toolbar.zoomIn}
          onClick={() => onZoomChange(Math.min(4, zoom + 0.1))}
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          aria-label={strings.toolbar.fitPage}
          title={strings.toolbar.fitPage}
          onClick={onFitPage}
        >
          <Scan size={16} />
        </button>
      </div>
      <button
        className="export-button"
        type="button"
        aria-label={strings.toolbar.export}
        onClick={onExport}
      >
        <Download size={16} />
        {strings.toolbar.export}
      </button>
      <IconButton label={strings.toolbar.help} onClick={onOpenHelp}>
        <HelpCircle size={18} />
      </IconButton>
    </div>
  );
}
