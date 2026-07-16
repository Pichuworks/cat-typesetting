import { useEffect, useRef, useState } from 'react';
import { LayoutGrid, X } from 'lucide-react';
import type {
  FixedProductCreationSpec,
  MixedProductCreationSpec,
  OptimizedFixedLayoutMode,
} from '@/app/commands/project-commands';
import { strings } from '@/app/i18n';
import type { LayoutResult } from '@/domain/layout';
import type { ProjectDocument } from '@/domain/project';
import { LayoutPanel } from './LayoutPanel';
import { MixedLayoutPanel } from './MixedLayoutPanel';
import { ProductCreator, type ImpositionMode, type ImpositionWorkflowSpec } from './ProductCreator';

export interface ImpositionDialogProps {
  project: ProjectDocument;
  onCreate: (spec: FixedProductCreationSpec) => void;
  onApplyLayout: (result: LayoutResult, spec: FixedProductCreationSpec) => void;
  onCreateOptimized: (
    spec: FixedProductCreationSpec,
    result: LayoutResult,
    mode: OptimizedFixedLayoutMode,
  ) => void;
  onCreateMixed: (spec: MixedProductCreationSpec, result: LayoutResult) => void;
  onClose: () => void;
}

const initialMode = (project: ProjectDocument): ImpositionMode => {
  const mode = project.layoutRequest.mode;
  return mode === 'fixed-size-fixed-quantity' ||
    mode === 'fixed-size-maximum-quantity' ||
    mode === 'fixed-quantity-maximum-size' ||
    mode === 'mixed-size'
    ? mode
    : 'fixed-size-fixed-quantity';
};

const initialMixedSpec = (project: ProjectDocument): MixedProductCreationSpec => {
  const request = project.layoutRequest;
  const item = project.items[0];
  if (request.mode === 'mixed-size') {
    return {
      groups: request.groups.map((group) => ({ ...group })),
      optimization: request.optimization,
      bleedMm: item?.bleedInsetsMm.top ?? 0,
      safeMm: item?.safeInsetsMm.top ?? 5,
      gapMm: request.gapMm,
      spacingStrategy: request.spacingStrategy,
      cuttingChannelMm: request.cuttingChannelMm,
      assetShortagePolicy: request.assetShortagePolicy,
    };
  }
  return {
    groups: [
      {
        id: 'mixed-group-1',
        name: strings.imposition.defaultMixedGroupName(1),
        trimWidthMm: item?.trimBoxMm.width ?? 100,
        trimHeightMm: item?.trimBoxMm.height ?? 148,
        quantity: 1,
        allowRotation: true,
      },
      {
        id: 'mixed-group-2',
        name: strings.imposition.defaultMixedGroupName(2),
        trimWidthMm: 50,
        trimHeightMm: 70,
        quantity: 1,
        allowRotation: true,
      },
    ],
    optimization: 'cut-efficiency',
    bleedMm: item?.bleedInsetsMm.top ?? 0,
    safeMm: item?.safeInsetsMm.top ?? 5,
    gapMm: 0,
    spacingStrategy: 'auto',
    cuttingChannelMm: 0,
    assetShortagePolicy: 'blank',
  };
};

const initialSpec = (project: ProjectDocument): ImpositionWorkflowSpec => {
  const request = project.layoutRequest;
  if (request.mode === 'fixed-size-fixed-quantity') {
    return {
      trimWidthMm: request.trimWidthMm,
      trimHeightMm: request.trimHeightMm,
      quantity: request.quantity,
      bleedMm: project.items[0]?.bleedInsetsMm.top ?? 0,
      safeMm: project.items[0]?.safeInsetsMm.top ?? 5,
      gapMm: request.gapMm,
      spacingStrategy: request.spacingStrategy,
      cuttingChannelMm: request.cuttingChannelMm,
      allowRotation: request.allowRotation,
      allowScaleDown: request.allowScaleDown,
      assetShortagePolicy: request.assetShortagePolicy,
      aspectRatio: request.trimWidthMm / request.trimHeightMm,
    };
  }
  const item = project.items[0];
  if (request.mode === 'fixed-size-maximum-quantity') {
    return {
      trimWidthMm: request.trimWidthMm,
      trimHeightMm: request.trimHeightMm,
      quantity: project.items.length || 1,
      bleedMm: item?.bleedInsetsMm.top ?? 0,
      safeMm: item?.safeInsetsMm.top ?? 5,
      gapMm: request.gapMm,
      spacingStrategy: request.spacingStrategy,
      cuttingChannelMm: request.cuttingChannelMm,
      allowRotation: request.allowRotation,
      allowScaleDown: false,
      assetShortagePolicy: request.assetShortagePolicy,
      aspectRatio: request.trimWidthMm / request.trimHeightMm,
    };
  }
  if (request.mode === 'fixed-quantity-maximum-size') {
    const trimHeightMm = item?.trimBoxMm.height ?? 100;
    return {
      trimWidthMm: trimHeightMm * request.aspectRatio,
      trimHeightMm,
      quantity: request.quantity,
      bleedMm: item?.bleedInsetsMm.top ?? 0,
      safeMm: item?.safeInsetsMm.top ?? 5,
      gapMm: request.gapMm,
      spacingStrategy: request.spacingStrategy,
      cuttingChannelMm: request.cuttingChannelMm,
      allowRotation: request.allowRotation,
      allowScaleDown: false,
      assetShortagePolicy: request.assetShortagePolicy,
      aspectRatio: request.aspectRatio,
    };
  }
  return {
    trimWidthMm: item?.trimBoxMm.width ?? 100,
    trimHeightMm: item?.trimBoxMm.height ?? 148,
    quantity: project.items.length || 1,
    bleedMm: item?.bleedInsetsMm.top ?? 0,
    safeMm: item?.safeInsetsMm.top ?? 5,
    gapMm: 3,
    spacingStrategy: 'auto',
    cuttingChannelMm: 0,
    allowRotation: true,
    allowScaleDown: false,
    assetShortagePolicy: 'blank',
    aspectRatio: (item?.trimBoxMm.width ?? 100) / (item?.trimBoxMm.height ?? 148),
  };
};

export function ImpositionDialog({
  project,
  onCreate,
  onApplyLayout,
  onCreateOptimized,
  onCreateMixed,
  onClose,
}: ImpositionDialogProps) {
  const [mode, setMode] = useState<ImpositionMode>(() => initialMode(project));
  const [spec, setSpec] = useState(() => initialSpec(project));
  const [mixedSpec, setMixedSpec] = useState(() => initialMixedSpec(project));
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
          <div className="imposition-mode-tabs" role="tablist" aria-label={strings.imposition.mode}>
            {(
              [
                ['fixed-size-fixed-quantity', strings.imposition.modeFixed],
                ['fixed-size-maximum-quantity', strings.imposition.modeMaximumQuantity],
                ['fixed-quantity-maximum-size', strings.imposition.modeMaximumSize],
                ['mixed-size', strings.imposition.modeMixed],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                onClick={() => setMode(value)}
              >
                {label}
              </button>
            ))}
          </div>
          {mode === 'mixed-size' ? (
            <MixedLayoutPanel
              project={project}
              spec={mixedSpec}
              onChange={setMixedSpec}
              onCreate={onCreateMixed}
            />
          ) : (
            <>
              <ProductCreator
                mode={mode}
                spec={spec}
                assetCount={project.assets.length}
                onChange={setSpec}
                onCreate={() => onCreate(spec)}
              />
              <LayoutPanel
                key={mode}
                mode={mode}
                project={project}
                spec={spec}
                onApply={onApplyLayout}
                onCreateOptimized={onCreateOptimized}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
