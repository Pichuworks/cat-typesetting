import { useRef, useState } from 'react';
import { ImagePlus, Images, Upload, X } from 'lucide-react';
import { strings } from '@/app/i18n';

interface AssetPanelProps {
  open: boolean;
  drawer: boolean;
  files: readonly File[];
  onFiles: (files: File[]) => void;
  onClose: () => void;
}

export function AssetPanel({ open, drawer, files, onFiles, onClose }: AssetPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const acceptFiles = (list: FileList | null) => {
    if (list !== null && list.length > 0) onFiles(Array.from(list));
  };

  return (
    <aside
      className="side-panel asset-panel"
      data-open={open}
      aria-hidden={drawer && !open}
      inert={drawer && !open ? true : undefined}
      role="region"
      aria-label={strings.assets.title}
    >
      <div className="panel-chrome">
        <div>
          <h2>{strings.assets.title}</h2>
          <span>{strings.assets.count(files.length)}</span>
        </div>
        <button
          className="panel-close"
          type="button"
          aria-label={strings.assets.close}
          title={strings.assets.close}
          onClick={onClose}
        >
          <X size={16} />
        </button>
      </div>
      <div className="asset-actions">
        <input
          ref={inputRef}
          className="visually-hidden"
          type="file"
          accept="image/jpeg,image/png,image/tiff,.tif,.tiff"
          multiple
          onChange={(event) => acceptFiles(event.currentTarget.files)}
        />
        <button className="import-button" type="button" onClick={() => inputRef.current?.click()}>
          <Upload size={16} />
          {strings.assets.import}
        </button>
      </div>
      <button
        className="asset-dropzone"
        data-dragging={dragging}
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragEnter={() => setDragging(true)}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          acceptFiles(event.dataTransfer.files);
        }}
      >
        <ImagePlus size={20} />
        <strong>{strings.assets.dropTitle}</strong>
        <span>{strings.assets.dropHint}</span>
      </button>
      {files.length === 0 ? (
        <div className="empty-assets">
          <Images size={28} strokeWidth={1.5} />
          <strong>{strings.assets.emptyTitle}</strong>
          <p>{strings.assets.emptyHint}</p>
        </div>
      ) : (
        <ul className="asset-list">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.lastModified}-${index}`}>
              <span className="asset-file-icon">
                <Images size={17} />
              </span>
              <span>
                <strong>{file.name}</strong>
                <small>{(file.size / 1024 / 1024).toFixed(2)} MiB</small>
              </span>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
