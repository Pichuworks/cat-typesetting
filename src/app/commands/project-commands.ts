import type { InsetsMm, RectMm } from '@/domain/common';
import type { CropMarkSpec, LayoutResult } from '@/domain/layout';
import type { PrintConditionProfile } from '@/domain/print-profile';
import type {
  AssetRecord,
  IccProfileResource,
  NormalizedCrop,
  ProductItem,
  ProjectDocument,
} from '@/domain/project';

const itemIdSet = (itemIds: readonly string[]) => new Set(itemIds);

const moveRect = (rect: RectMm, dxMm: number, dyMm: number): RectMm => ({
  ...rect,
  x: rect.x + dxMm,
  y: rect.y + dyMm,
});

const requireFinite = (value: number, label: string) => {
  if (!Number.isFinite(value)) throw new RangeError(`${label} must be finite`);
};

export const moveProjectItems = (
  project: ProjectDocument,
  itemIds: readonly string[],
  dxMm: number,
  dyMm: number,
): ProjectDocument => {
  requireFinite(dxMm, 'Horizontal move');
  requireFinite(dyMm, 'Vertical move');
  const ids = itemIdSet(itemIds);
  return {
    ...project,
    items: project.items.map((item) =>
      ids.has(item.id) && !item.locked
        ? {
            ...item,
            trimBoxMm: moveRect(item.trimBoxMm, dxMm, dyMm),
            ...(item.placement !== undefined && {
              placement: {
                ...item.placement,
                frameMm: moveRect(item.placement.frameMm, dxMm, dyMm),
              },
            }),
          }
        : item,
    ),
  };
};

export const resizeProjectItem = (
  project: ProjectDocument,
  itemId: string,
  size: { width: number; height: number },
): ProjectDocument => {
  if (
    !Number.isFinite(size.width) ||
    !Number.isFinite(size.height) ||
    size.width <= 0 ||
    size.height <= 0
  ) {
    throw new RangeError('Item dimensions must be finite and positive');
  }
  return {
    ...project,
    items: project.items.map((item) => {
      if (item.id !== itemId || item.locked) return item;
      const trimBoxMm = { ...item.trimBoxMm, width: size.width, height: size.height };
      return {
        ...item,
        trimBoxMm,
        ...(item.placement !== undefined && {
          placement: { ...item.placement, frameMm: { ...trimBoxMm } },
        }),
      };
    }),
  };
};

export const setProjectItemRect = (
  project: ProjectDocument,
  itemId: string,
  rect: RectMm,
): ProjectDocument => {
  if (
    !Number.isFinite(rect.x) ||
    !Number.isFinite(rect.y) ||
    !Number.isFinite(rect.width) ||
    !Number.isFinite(rect.height) ||
    rect.width <= 0 ||
    rect.height <= 0
  ) {
    throw new RangeError('Item rectangle must be finite with positive dimensions');
  }
  return {
    ...project,
    items: project.items.map((item) =>
      item.id === itemId && !item.locked
        ? {
            ...item,
            trimBoxMm: { ...rect },
            ...(item.placement !== undefined && {
              placement: { ...item.placement, frameMm: { ...rect } },
            }),
          }
        : item,
    ),
  };
};

export const rotateProjectItems = (
  project: ProjectDocument,
  itemIds: readonly string[],
): ProjectDocument => {
  const ids = itemIdSet(itemIds);
  return {
    ...project,
    items: project.items.map((item) => {
      if (!ids.has(item.id) || item.locked) return item;
      const centerX = item.trimBoxMm.x + item.trimBoxMm.width / 2;
      const centerY = item.trimBoxMm.y + item.trimBoxMm.height / 2;
      const trimBoxMm = {
        x: centerX - item.trimBoxMm.height / 2,
        y: centerY - item.trimBoxMm.width / 2,
        width: item.trimBoxMm.height,
        height: item.trimBoxMm.width,
      };
      return {
        ...item,
        trimBoxMm,
        ...(item.placement !== undefined && {
          placement: {
            ...item.placement,
            frameMm: { ...trimBoxMm },
            rotationDeg: ((item.placement.rotationDeg + 90) % 360) as 0 | 90 | 180 | 270,
          },
        }),
      };
    }),
  };
};

export const addProjectItem = (project: ProjectDocument, item: ProductItem): ProjectDocument => ({
  ...project,
  items: [...project.items, item],
});

export const addProjectAsset = (
  project: ProjectDocument,
  asset: AssetRecord,
  profile?: IccProfileResource,
): ProjectDocument => {
  const existingProfile =
    profile === undefined
      ? undefined
      : project.profiles.find((candidate) => candidate.id === profile.id);
  if (existingProfile !== undefined && existingProfile.sha256 !== profile?.sha256) {
    throw new Error(`ICC profile id collision: ${existingProfile.id}`);
  }
  return {
    ...project,
    assets: [...project.assets, asset],
    profiles:
      profile === undefined || existingProfile !== undefined
        ? project.profiles
        : [...project.profiles, profile],
  };
};

export const deleteProjectItems = (
  project: ProjectDocument,
  itemIds: readonly string[],
): ProjectDocument => {
  const ids = itemIdSet(itemIds);
  return {
    ...project,
    items: project.items.filter((item) => !ids.has(item.id) || item.locked),
  };
};

export const replacePrintProfile = (
  project: ProjectDocument,
  printProfile: PrintConditionProfile,
): ProjectDocument => ({ ...project, printProfile });

export const replaceCropMarks = (
  project: ProjectDocument,
  cropMarks: CropMarkSpec,
): ProjectDocument => ({ ...project, cropMarks });

export const replaceImpositionInsets = (
  project: ProjectDocument,
  impositionInsetsMm: InsetsMm,
): ProjectDocument => ({ ...project, impositionInsetsMm: { ...impositionInsetsMm } });

export const updateItemBleed = (
  project: ProjectDocument,
  itemIds: readonly string[],
  bleedInsetsMm: InsetsMm,
): ProjectDocument => {
  const ids = itemIdSet(itemIds);
  return {
    ...project,
    items: project.items.map((item) =>
      ids.has(item.id) ? { ...item, bleedInsetsMm: { ...bleedInsetsMm } } : item,
    ),
  };
};

export const updateImageCrop = (
  project: ProjectDocument,
  itemId: string,
  crop: NormalizedCrop,
): ProjectDocument => ({
  ...project,
  items: project.items.map((item) =>
    item.id === itemId && item.placement !== undefined
      ? { ...item, placement: { ...item.placement, crop: { ...crop } } }
      : item,
  ),
});

export const applyLayoutToProject = (
  project: ProjectDocument,
  result: LayoutResult,
): ProjectDocument => {
  const placements = new Map(result.placements.map((placement) => [placement.itemId, placement]));
  return {
    ...project,
    items: project.items.map((item) => {
      const placement = placements.get(item.id);
      if (placement === undefined) return item;
      return {
        ...item,
        trimBoxMm: { ...placement.rectMm },
        ...(item.placement !== undefined && {
          placement: { ...item.placement, frameMm: { ...placement.rectMm } },
        }),
      };
    }),
  };
};
