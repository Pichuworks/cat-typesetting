import type { ReactNode } from 'react';
import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignHorizontalSpaceBetween,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  AlignVerticalSpaceBetween,
} from 'lucide-react';
import { strings } from '@/app/i18n';
import type { AlignmentMode } from '@/editor/alignment';

export interface SelectionArrangeToolbarProps {
  selectedCount: number;
  disabled: boolean;
  onAlign: (mode: AlignmentMode) => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
}

export function SelectionArrangeToolbar({
  selectedCount,
  disabled,
  onAlign,
  onDistribute,
}: SelectionArrangeToolbarProps) {
  if (selectedCount < 2) return null;
  return (
    <div className="selection-arrange-toolbar" role="toolbar" aria-label={strings.canvas.arrange}>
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
