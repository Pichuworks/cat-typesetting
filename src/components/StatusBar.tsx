import { useMemo } from 'react';
import { CheckCircle2, HardDrive, Ruler, ScanLine, TriangleAlert } from 'lucide-react';
import { strings } from '@/app/i18n';
import type { ProductItem, ProjectDocument } from '@/domain/project';
import { getPaperBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { rectMmToPixelBounds } from '@/geometry/units';
import { evaluateProjectFeasibility } from '@/rendering';

const formatNumber = (value: number) => Number(value.toFixed(2)).toString();

export function StatusBar({
  project,
  selectedItem,
  persistenceLifecycle,
  message,
}: {
  project: ProjectDocument;
  selectedItem?: ProductItem;
  persistenceLifecycle?: 'disabled' | 'initializing' | 'ready' | 'error';
  message?: string;
}) {
  const paper = getPaperBoxMm(project.printProfile);
  const printable = getPrintableBoxMm(project.printProfile);
  const range = project.export.range === 'paper-box' ? paper : printable;
  const pixels = rectMmToPixelBounds({ ...range, x: 0, y: 0 }, project.export.ppi);
  const rawBytes = pixels.width * pixels.height * 4;
  const feasibility = useMemo(() => evaluateProjectFeasibility(project), [project]);
  const fitLabel = !feasibility.geometricFit
    ? strings.status.geometricFail
    : feasibility.processingFit
      ? strings.status.fit
      : strings.status.processingFail;
  return (
    <footer className="studio-statusbar" role="status" aria-label={strings.status.label}>
      <span>{`${project.printProfile.paper.name} · ${paper.width} × ${paper.height} mm`}</span>
      <span>
        <Ruler size={13} /> {`Printable Box · ${printable.width} × ${printable.height} mm`}
      </span>
      <span>{`${project.export.ppi} PPI`}</span>
      <span>
        <ScanLine size={13} /> {`${pixels.width} × ${pixels.height} px`}
      </span>
      <span>
        <HardDrive size={13} />
        {strings.status.memoryEstimate((rawBytes / 1024 / 1024).toFixed(1))}
      </span>
      {selectedItem !== undefined && (
        <span>
          {strings.status.selected(
            selectedItem.name,
            formatNumber(selectedItem.trimBoxMm.width),
            formatNumber(selectedItem.trimBoxMm.height),
          )}
        </span>
      )}
      {persistenceLifecycle !== undefined && persistenceLifecycle !== 'disabled' && (
        <span className="status-persistence" data-lifecycle={persistenceLifecycle}>
          {persistenceLifecycle === 'ready'
            ? strings.status.localReady
            : persistenceLifecycle === 'initializing'
              ? strings.status.localInitializing
              : strings.status.localError}
        </span>
      )}
      {message !== undefined && <span className="status-message">{message}</span>}
      <span
        className="status-fit"
        data-geometric-fit={feasibility.geometricFit}
        data-processing-fit={feasibility.processingFit}
      >
        {feasibility.geometricFit && feasibility.processingFit ? (
          <CheckCircle2 size={13} />
        ) : (
          <TriangleAlert size={13} />
        )}{' '}
        {fitLabel}
      </span>
    </footer>
  );
}
