import type {
  ColorManagementSpec,
  CropMarkSpec,
  ExportSpec,
  PrintConditionProfile,
  ProjectDocument,
} from '@/domain';
import { WORKING_SPACE_XYZ_D50_FLOAT } from '@/domain/export';
import { DEFAULT_PPI_THRESHOLDS } from '@/domain/ppi';

export const makeP708Profile = (): PrintConditionProfile => ({
  id: 'epson-p708-a4-example',
  name: 'Epson P708 / A4 / Example',
  paper: {
    id: 'iso-a4',
    name: 'A4',
    widthMm: 210,
    heightMm: 297,
  },
  printer: {
    manufacturer: 'Epson',
    model: 'SureColor P708',
  },
  workflow: {
    application: 'epson-print-layout',
    controller: 'Epson Print Layout',
  },
  orientation: 'portrait',
  condition: {
    feedSource: 'rear fine-art feed',
    mediaClass: 'photo paper',
    duplex: false,
    borderless: false,
    feedEdge: 'short',
  },
  hardInsetsFeedRelativeMm: {
    leading: 3,
    trailing: 3,
    crossLeft: 3,
    crossRight: 3,
  },
  qualityInsetsFeedRelativeMm: {
    leading: 3,
    trailing: 3,
    crossLeft: 3,
    crossRight: 3,
  },
  userSafetyInsetsMm: {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  calibration: {
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
  },
  outputRecipe: {
    canvas: 'printable-area-raster',
    downstreamScaling: 'actual-size',
  },
  source: 'factory-preset',
  exampleValueNotice: true,
  requiresMeasurement: true,
});

export const defaultCropMarks = (): CropMarkSpec => ({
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
});

export const defaultExportSpec = (): ExportSpec => ({
  format: 'jpeg',
  ppi: 600,
  range: 'printable-box',
  quality: 95,
  colorSpace: 'srgb',
  bitsPerSample: 8,
});

export const defaultColorManagement = (): ColorManagementSpec => ({
  workingSpaceId: WORKING_SPACE_XYZ_D50_FLOAT,
  renderingIntent: 'relative-colorimetric',
  blackPointCompensation: true,
  inputProfileAssignments: { 'asset-1': 'profile-1' },
});

export const makeProject = (): ProjectDocument => ({
  schemaVersion: 2,
  id: 'project-1',
  name: 'Postcard layout',
  printProfile: makeP708Profile(),
  impositionInsetsMm: {
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  guidesMm: [],
  assets: [
    {
      id: 'asset-1',
      name: 'postcard.tif',
      mimeType: 'image/tiff',
      widthPx: 2400,
      heightPx: 3600,
      embeddedPpiX: 600,
      embeddedPpiY: 600,
      blobKey: 'assets/asset-1',
      iccProfileResourceId: 'profile-1',
      relinkState: 'linked',
    },
  ],
  profiles: [
    {
      id: 'profile-1',
      name: 'RGB output profile',
      blobKey: 'profiles/profile-1',
      sha256: 'a'.repeat(64),
      byteLength: 128,
      colorSpace: 'rgb',
      relinkState: 'linked',
    },
  ],
  items: [
    {
      id: 'item-1',
      name: 'Postcard',
      trimBoxMm: { x: 10, y: 10, width: 100, height: 148 },
      bleedInsetsMm: { top: 3, right: 3, bottom: 3, left: 3 },
      safeInsetsMm: { top: 5, right: 5, bottom: 5, left: 5 },
      placement: {
        assetId: 'asset-1',
        frameMm: { x: 10, y: 10, width: 100, height: 148 },
        crop: { x: 0, y: 0, width: 1, height: 1 },
        fitMode: 'cover',
        bleedMode: 'fill',
        alignment: { horizontal: 'center', vertical: 'center' },
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
        rotationDeg: 0,
        opacity: 1,
      },
      locked: false,
      aspectRatioLocked: true,
    },
  ],
  layoutRequest: { mode: 'manual' },
  cropMarks: defaultCropMarks(),
  export: defaultExportSpec(),
  ppiThresholds: { ...DEFAULT_PPI_THRESHOLDS },
  colorManagement: defaultColorManagement(),
});
