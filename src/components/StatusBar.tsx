import { CheckCircle2, HardDrive, Ruler, ScanLine } from 'lucide-react';
import { strings } from '@/app/i18n';

export function StatusBar() {
  return (
    <footer className="studio-statusbar" role="status" aria-label={strings.status.label}>
      <span>{strings.status.paper}</span>
      <span>
        <Ruler size={13} /> {strings.status.printable}
      </span>
      <span>{strings.status.ppi}</span>
      <span>
        <ScanLine size={13} /> {strings.status.pixels}
      </span>
      <span>
        <HardDrive size={13} /> {strings.status.memory}
      </span>
      <span className="status-fit">
        <CheckCircle2 size={13} /> {strings.status.fit}
      </span>
    </footer>
  );
}
