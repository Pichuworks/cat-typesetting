import { useEffect, useRef, useState } from 'react';
import { LayoutGrid, X } from 'lucide-react';
import type { FixedProductCreationSpec } from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';
import type { LayoutResult } from '@/domain/layout';
import type { ProjectDocument } from '@/domain/project';
import { LayoutPanel } from './LayoutPanel';
import { ProductCreator } from './ProductCreator';

export interface ImpositionDialogProps {
  project: ProjectDocument;
  onCreate: (spec: FixedProductCreationSpec) => void;
  onApplyLayout: (result: LayoutResult) => void;
  onClose: () => void;
}

const initialSpec = (project: ProjectDocument): FixedProductCreationSpec => {
  const request = project.layoutRequest;
  if (request.mode === 'fixed-size-fixed-quantity') {
    return {
      trimWidthMm: request.trimWidthMm,
      trimHeightMm: request.trimHeightMm,
      quantity: request.quantity,
      bleedMm: project.items[0]?.bleedInsetsMm.top ?? 0,
      safeMm: project.items[0]?.safeInsetsMm.top ?? 5,
      gapMm: request.gapMm,
      allowRotation: request.allowRotation,
      allowScaleDown: request.allowScaleDown,
      assetShortagePolicy: request.assetShortagePolicy,
    };
  }
  const item = project.items[0];
  return {
    trimWidthMm: item?.trimBoxMm.width ?? 100,
    trimHeightMm: item?.trimBoxMm.height ?? 148,
    quantity: project.items.length || 1,
    bleedMm: item?.bleedInsetsMm.top ?? 0,
    safeMm: item?.safeInsetsMm.top ?? 5,
    gapMm: 3,
    allowRotation: true,
    allowScaleDown: false,
    assetShortagePolicy: 'blank',
  };
};

export function ImpositionDialog({
  project,
  onCreate,
  onApplyLayout,
  onClose,
}: ImpositionDialogProps) {
  const [spec, setSpec] = useState(() => initialSpec(project));
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>('input, select, button')?.focus();
  }, []);
  return (
    <div className="modal-backdrop" role="presentation" onPointerDown={onClose}>
      <div
        ref={dialogRef}
        className="imposition-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="imposition-dialog-title"
        onPointerDown={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose();
        }}
      >
        <header>
          <span>
            <LayoutGrid size={18} />
            <h2 id="imposition-dialog-title">{strings.imposition.dialogTitle}</h2>
          </span>
          <button
            type="button"
            aria-label={strings.imposition.close}
            title={strings.imposition.close}
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>
        <div className="imposition-dialog-body">
          <ProductCreator
            spec={spec}
            assetCount={project.assets.length}
            onChange={setSpec}
            onCreate={() => onCreate(spec)}
          />
          <LayoutPanel project={project} spec={spec} onApply={onApplyLayout} />
        </div>
      </div>
    </div>
  );
}
