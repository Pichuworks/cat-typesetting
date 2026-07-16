import type { ReactNode } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignHorizontalSpaceBetween,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalSpaceBetween,
  Trash2,
} from 'lucide-react';
import { strings } from '@/app/i18n';
import type { AlignmentMode, CenterAxis } from '@/editor/alignment';

export interface SelectionArrangeToolbarProps {
  selectedCount: number;
  disabled: boolean;
  onAlign: (mode: AlignmentMode) => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
  onCenterInImposition: (axis: CenterAxis) => void;
  onDelete: () => void;
}

export function SelectionArrangeToolbar({
  selectedCount,
  disabled,
  onAlign,
  onDistribute,
  onCenterInImposition,
  onDelete,
}: SelectionArrangeToolbarProps) {
  if (selectedCount < 1) return null;
  return (
    <div className="selection-arrange-toolbar" role="toolbar" aria-label={strings.canvas.arrange}>
      {selectedCount >= 2 && (
        <>
          <ArrangeButton
            label={strings.canvas.alignLeft}
            disabled={disabled}
            onClick={() => onAlign('left')}
          >
            <AlignHorizontalJustifyStart size={15} />
          </ArrangeButton>
          <ArrangeButton
            label={strings.canvas.alignHorizontalCenter}
            disabled={disabled}
            onClick={() => onAlign('horizontal-center')}
          >
            <AlignHorizontalJustifyCenter size={15} />
          </ArrangeButton>
          <ArrangeButton
            label={strings.canvas.alignRight}
            disabled={disabled}
            onClick={() => onAlign('right')}
          >
            <AlignHorizontalJustifyEnd size={15} />
          </ArrangeButton>
          <ArrangeButton
            label={strings.canvas.alignTop}
            disabled={disabled}
            onClick={() => onAlign('top')}
          >
            <AlignVerticalJustifyStart size={15} />
          </ArrangeButton>
          <ArrangeButton
            label={strings.canvas.alignVerticalCenter}
            disabled={disabled}
            onClick={() => onAlign('vertical-center')}
          >
            <AlignVerticalJustifyCenter size={15} />
          </ArrangeButton>
          <ArrangeButton
            label={strings.canvas.alignBottom}
            disabled={disabled}
            onClick={() => onAlign('bottom')}
          >
            <AlignVerticalJustifyEnd size={15} />
          </ArrangeButton>
          <span className="selection-arrange-divider" aria-hidden="true" />
          <ArrangeButton
            label={strings.canvas.distributeHorizontal}
            disabled={disabled || selectedCount < 3}
            onClick={() => onDistribute('horizontal')}
          >
            <AlignHorizontalSpaceBetween size={15} />
          </ArrangeButton>
          <ArrangeButton
            label={strings.canvas.distributeVertical}
            disabled={disabled || selectedCount < 3}
            onClick={() => onDistribute('vertical')}
          >
            <AlignVerticalSpaceBetween size={15} />
          </ArrangeButton>
          <span className="selection-arrange-divider" aria-hidden="true" />
        </>
      )}
      <ArrangeButton
        label={strings.canvas.centerInImpositionHorizontal}
        disabled={disabled}
        onClick={() => onCenterInImposition('horizontal')}
      >
        <AlignCenterHorizontal size={15} />
      </ArrangeButton>
      <ArrangeButton
        label={strings.canvas.centerInImpositionVertical}
        disabled={disabled}
        onClick={() => onCenterInImposition('vertical')}
      >
        <AlignCenterVertical size={15} />
      </ArrangeButton>
      <span className="selection-arrange-divider" aria-hidden="true" />
      <ArrangeButton label={strings.canvas.deleteSelection} disabled={disabled} onClick={onDelete}>
        <Trash2 size={15} />
      </ArrangeButton>
    </div>
  );
}

function ArrangeButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
