import { Columns2, Lock, Rows2, Trash2, Unlock } from 'lucide-react';
import type { ReactNode } from 'react';
import { strings } from '@/app/i18n';
import type { GuideSpec } from '@/domain/project';

export interface GuideToolbarProps {
  selectedGuide: GuideSpec | undefined;
  maximumMm: number | undefined;
  onAdd: (axis: GuideSpec['axis']) => void;
  onBeginPositionEdit: () => void;
  onChangePosition: (positionMm: number) => void;
  onCommitPositionEdit: () => void;
  onCancelPositionEdit: () => void;
  onToggleLocked: () => void;
  onDelete: () => void;
}

const IconButton = ({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) => (
  <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}>
    {children}
  </button>
);

export function GuideToolbar({
  selectedGuide,
  maximumMm,
  onAdd,
  onBeginPositionEdit,
  onChangePosition,
  onCommitPositionEdit,
  onCancelPositionEdit,
  onToggleLocked,
  onDelete,
}: GuideToolbarProps) {
  return (
    <div className="guide-toolbar" role="toolbar" aria-label={strings.canvas.guidesToolbar}>
      <IconButton label={strings.canvas.addVerticalGuide} onClick={() => onAdd('vertical')}>
        <Columns2 size={14} />
      </IconButton>
      <IconButton label={strings.canvas.addHorizontalGuide} onClick={() => onAdd('horizontal')}>
        <Rows2 size={14} />
      </IconButton>
      {selectedGuide !== undefined && maximumMm !== undefined && (
        <>
          <span className="guide-toolbar-divider" aria-hidden="true" />
          <label className="guide-position-control">
            <span>{strings.canvas.guidePosition}</span>
            <input
              aria-label={strings.canvas.guidePosition}
              type="number"
              min="0"
              max={maximumMm}
              step="0.1"
              disabled={selectedGuide.locked}
              value={selectedGuide.positionMm}
              onFocus={onBeginPositionEdit}
              onBlur={onCommitPositionEdit}
              onChange={(event) => {
                const value = event.currentTarget.valueAsNumber;
                if (Number.isFinite(value) && value >= 0 && value <= maximumMm)
                  onChangePosition(value);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
                if (event.key === 'Escape') {
                  onCancelPositionEdit();
                  event.currentTarget.blur();
                }
              }}
            />
            <span>mm</span>
          </label>
          <IconButton
            label={selectedGuide.locked ? strings.canvas.unlockGuide : strings.canvas.lockGuide}
            onClick={onToggleLocked}
          >
            {selectedGuide.locked ? <Lock size={14} /> : <Unlock size={14} />}
          </IconButton>
          <IconButton
            label={strings.canvas.deleteGuide}
            disabled={selectedGuide.locked}
            onClick={onDelete}
          >
            <Trash2 size={14} />
          </IconButton>
        </>
      )}
    </div>
  );
}
