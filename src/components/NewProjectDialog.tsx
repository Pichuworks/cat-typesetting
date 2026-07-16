import { useEffect, useRef, useState } from 'react';
import { FilePlus2, TriangleAlert, X } from 'lucide-react';
import { strings } from '@/app/i18n';

export function NewProjectDialog({
  initialName,
  onCreate,
  onClose,
}: {
  initialName: string;
  onCreate: (name: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const inputRef = useRef<HTMLInputElement>(null);
  const normalizedName = name.trim();
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  return (
    <div className="modal-backdrop" role="presentation" onPointerDown={onClose}>
      <form
        className="new-project-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-title"
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (normalizedName.length > 0) onCreate(normalizedName);
        }}
      >
        <header className="dialog-header">
          <div>
            <h2 id="new-project-title">
              <FilePlus2 size={16} />
              {strings.newProject.title}
            </h2>
            <p>{strings.newProject.subtitle}</p>
          </div>
          <button type="button" aria-label={strings.newProject.close} onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        <div className="new-project-dialog-body">
          <label className="field-stack">
            <span>{strings.properties.projectName}</span>
            <input
              ref={inputRef}
              aria-label={strings.properties.projectName}
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          </label>
          <p className="new-project-warning">
            <TriangleAlert size={15} />
            {strings.newProject.warning}
          </p>
        </div>
        <footer className="dialog-actions">
          <button type="button" onClick={onClose}>
            {strings.newProject.cancel}
          </button>
          <button className="primary-button" type="submit" disabled={normalizedName.length === 0}>
            {strings.newProject.create}
          </button>
        </footer>
      </form>
    </div>
  );
}
