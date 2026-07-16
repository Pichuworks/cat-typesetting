import { ProjectDocumentSchema, type ProjectDocument } from '@/domain/project';
import { WORKING_SPACE_XYZ_D50_FLOAT } from '@/domain/export';
import { DEFAULT_PPI_THRESHOLDS } from '@/domain/ppi';
import { getFactoryPrintProfile } from '@/presets';
import { strings } from './i18n';

/** Create the validated local document shown when no autosave is available. */
export const createDefaultProject = (
  name: string = strings.newProject.defaultName,
): ProjectDocument =>
  ProjectDocumentSchema.parse({
    schemaVersion: 2,
    id: crypto.randomUUID(),
    name,
    printProfile: getFactoryPrintProfile('epson-p708-a4-example'),
    impositionInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
    assets: [],
    profiles: [],
    items: [
      {
        id: crypto.randomUUID(),
        name: strings.newProject.starterProductName,
        trimBoxMm: { x: 55, y: 74.5, width: 100, height: 148 },
        bleedInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
        safeInsetsMm: { top: 5, right: 5, bottom: 5, left: 5 },
        locked: false,
        aspectRatioLocked: true,
      },
    ],
    layoutRequest: { mode: 'manual' },
    cropMarks: {
      enabled: true,
      strategy: 'auto',
      style: 'single',
      lengthMm: 5,
      offsetMm: 3,
      clearanceMm: 0,
      strokeMm: 0.1,
      colorMode: 'neutral-black',
      reserveSpace: 'automatic',
      collisionPolicy: 'switch-to-shared',
    },
    export: {
      format: 'jpeg',
      ppi: 600,
      range: 'printable-box',
      quality: 95,
      colorSpace: 'srgb',
      bitsPerSample: 8,
    },
    ppiThresholds: { ...DEFAULT_PPI_THRESHOLDS },
    colorManagement: {
      workingSpaceId: WORKING_SPACE_XYZ_D50_FLOAT,
      renderingIntent: 'relative-colorimetric',
      blackPointCompensation: true,
      inputProfileAssignments: {},
    },
  });
