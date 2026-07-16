import { useEffect, useRef } from 'react';
import { FileArchive, Keyboard, Palette, Route, X } from 'lucide-react';
import { strings } from '@/app/i18n';
import { APPLICATION_VERSION } from '../version';

export interface HelpDialogProps {
  onClose: () => void;
}

export function HelpDialog({ onClose }: HelpDialogProps) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
    closeButton.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      previouslyFocused?.focus();
    };
  }, []);

  return (
    <div className="modal-backdrop" role="presentation" onPointerDown={onClose}>
      <section
        className="help-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-dialog-title"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <header className="dialog-header">
          <div>
            <h2 id="help-dialog-title">{strings.help.title}</h2>
            <p>{strings.help.subtitle}</p>
            <p>{strings.help.version(APPLICATION_VERSION)}</p>
          </div>
          <button ref={closeButton} type="button" aria-label={strings.help.close} onClick={onClose}>
            <X size={17} />
          </button>
        </header>

        <div className="help-dialog-body">
          <section className="help-section">
            <h3>
              <Route size={15} />
              {strings.help.workflow}
            </h3>
            <ol>
              {strings.help.workflowSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>

          <section className="help-section">
            <h3>
              <Keyboard size={15} />
              {strings.help.shortcuts}
            </h3>
            <dl className="shortcut-list">
              {strings.help.shortcutRows.map(([shortcut, action]) => (
                <div key={shortcut}>
                  <dt>{shortcut}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="help-section help-section--wide">
            <h3>
              <Palette size={15} />
              {strings.help.formats}
            </h3>
            <dl className="help-facts">
              <div>
                <dt>{strings.help.inputFormats}</dt>
                <dd>{strings.help.inputFormatsValue}</dd>
              </div>
              <div>
                <dt>{strings.help.outputFormats}</dt>
                <dd>{strings.help.outputFormatsValue}</dd>
              </div>
              <div>
                <dt>{strings.help.colorPipeline}</dt>
                <dd>{strings.help.colorPipelineValue}</dd>
              </div>
              <div>
                <dt>{strings.help.pdfBoundary}</dt>
                <dd>{strings.help.pdfBoundaryValue}</dd>
              </div>
            </dl>
          </section>

          <section className="help-section help-section--wide">
            <h3>
              <FileArchive size={15} />
              {strings.help.localProject}
            </h3>
            <p>{strings.help.localProjectBody}</p>
            <p className="help-memory-notice">{strings.help.memoryNotice}</p>
          </section>
        </div>
      </section>
    </div>
  );
}
