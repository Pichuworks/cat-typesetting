import {
  PrintConditionProfileSchema,
  type FeedEdge,
  type PaperSpec,
  type PrintConditionProfile,
} from '@/domain/print-profile';
import { getPaperPreset } from './papers';

const ZERO_FEED_INSETS = {
  leading: 0,
  trailing: 0,
  crossLeft: 0,
  crossRight: 0,
} as const;

const baseProfile = (
  id: string,
  name: string,
  manufacturer: string,
  model: string,
  paper: PaperSpec,
  application: PrintConditionProfile['workflow']['application'],
): PrintConditionProfile => ({
  id,
  name,
  paper,
  printer: { manufacturer, model },
  workflow: { application },
  orientation: 'portrait',
  condition: {
    duplex: false,
    borderless: false,
    feedEdge: 'short',
  },
  hardInsetsFeedRelativeMm: { ...ZERO_FEED_INSETS },
  userSafetyInsetsMm: { top: 0, right: 0, bottom: 0, left: 0 },
  calibration: { offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1 },
  outputRecipe: {
    canvas: 'printable-area-raster',
    downstreamScaling: 'actual-size',
  },
  source: 'factory-preset',
  exampleValueNotice: true,
  requiresMeasurement: true,
});

const p708Profile = (): PrintConditionProfile => ({
  ...baseProfile(
    'epson-p708-a4-example',
    'Epson P708 / A4 / 示例值',
    'Epson',
    'SureColor P708',
    getPaperPreset('iso-a4'),
    'epson-print-layout',
  ),
  workflow: {
    application: 'epson-print-layout',
    controller: 'Epson Print Layout',
  },
  condition: {
    feedSource: '示例：自动进纸',
    mediaClass: '示例：普通有边距介质',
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
  outputRecipe: {
    canvas: 'printable-area-raster',
    downstreamScaling: 'fit-printable-area',
  },
});

const structuralProfiles = (): PrintConditionProfile[] => [
  baseProfile(
    'canon-g580-structure',
    'Canon G580 / 可编辑结构',
    'Canon',
    'G580',
    getPaperPreset('iso-a4'),
    'canon-driver',
  ),
  baseProfile(
    'epson-l15168-structure',
    'Epson L15168 / 可编辑结构',
    'Epson',
    'L15168',
    getPaperPreset('iso-a3'),
    'epson-driver',
  ),
];

const c850Profiles = (): PrintConditionProfile[] => {
  const profiles: PrintConditionProfile[] = [];
  for (const paperId of ['iso-a4', 'iso-a3'] as const) {
    for (const duplex of [false, true] as const) {
      for (const feedEdge of ['short', 'long'] as const satisfies readonly FeedEdge[]) {
        const paper = getPaperPreset(paperId);
        const side = duplex ? 'duplex' : 'simplex';
        const profile = baseProfile(
          `canon-c850-fiery-${paperId}-${side}-${feedEdge}`,
          `Canon imagePRESS C850 / ${paper.name} / ${duplex ? '双面' : '单面'} / ${
            feedEdge === 'long' ? '长边进纸' : '短边进纸'
          }`,
          'Canon',
          'imagePRESS C850',
          paper,
          'fiery',
        );
        profile.workflow.controller = 'Fiery';
        profile.condition.duplex = duplex;
        profile.condition.feedEdge = feedEdge;
        profiles.push(profile);
      }
    }
  }
  return profiles;
};

const createFactoryProfiles = (): PrintConditionProfile[] =>
  [p708Profile(), ...structuralProfiles(), ...c850Profiles()].map((profile) =>
    PrintConditionProfileSchema.parse(profile),
  );

export const listFactoryPrintProfiles = (): PrintConditionProfile[] =>
  createFactoryProfiles().map((profile) => PrintConditionProfileSchema.parse(profile));

export const getFactoryPrintProfile = (id: string): PrintConditionProfile => {
  const profile = createFactoryProfiles().find((candidate) => candidate.id === id);
  if (profile === undefined) {
    throw new RangeError(`Unknown print profile preset: ${id}`);
  }
  return PrintConditionProfileSchema.parse(profile);
};
