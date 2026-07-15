import { CheckCircle2, HardDrive, Ruler, ScanLine } from 'lucide-react';
import { strings } from '@/app/i18n';
import type { ProductItem, ProjectDocument } from '@/domain/project';
import { getPaperBoxMm, getPrintableBoxMm } from '@/geometry/boxes';
import { rectMmToPixelBounds } from '@/geometry/units';

const formatNumber = (value: number) => Number(value.toFixed(2)).toString();

export function StatusBar({
  project,
  selectedItem,
}: {
  project: ProjectDocument;
  selectedItem?: ProductItem;
}) {
  const paper = getPaperBoxMm(project.printProfile);
  const printable = getPrintableBoxMm(project.printProfile);
  const range = project.export.range === 'paper-box' ? paper : printable;
  const pixels = rectMmToPixelBounds({ ...range, x: 0, y: 0 }, project.export.ppi);
  const rawBytes = pixels.width * pixels.height * 4;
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
        <HardDrive size={13} /> {`约 ${(rawBytes / 1024 / 1024).toFixed(1)} MiB`}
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
      <span className="status-fit">
        <CheckCircle2 size={13} /> {strings.status.fit}
      </span>
    </footer>
  );
}
