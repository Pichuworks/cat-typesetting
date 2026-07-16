import { NameSchema, type InsetsMm, type RectMm } from '@/domain/common';
import type { CropMarkSpec, LayoutResult, MixedSizeGroup } from '@/domain/layout';
import { BUILTIN_SRGB_PROFILE_ID } from '@/domain/export';
import { PpiThresholdsSchema, type PpiThresholds } from '@/domain/ppi';
import type { PrintConditionProfile } from '@/domain/print-profile';
import type {
  AssetRecord,
  GuideSpec,
  IccProfileResource,
  ImagePlacement,
  NormalizedCrop,
  ProductItem,
  ProjectDocument,
} from '@/domain/project';
import { ProjectDocumentSchema } from '@/domain/project';
import { getImpositionBoxMm, getPaperBoxMm } from '@/geometry/boxes';
import { rotateInsetsClockwise } from '@/geometry/rect';
import { strings } from '@/app/i18n';
import {
  alignRects,
  centerRectsInBounds,
  distributeRects,
  type AlignmentMode,
  type CenterAxis,
} from '@/editor/alignment';
import { mixedLayoutItemId } from '@/layout/mixed-size';
import { minimumTrimGapMm, type SpacingStrategy } from '@/layout/spacing';

export type ProductSpacingStrategy = 'auto' | SpacingStrategy;

interface ProductSpacingSpec {
  bleedMm: number;
  gapMm: number;
  spacingStrategy?: ProductSpacingStrategy;
  cuttingChannelMm?: number;
}

export interface FixedProductCreationSpec {
  trimWidthMm: number;
  trimHeightMm: number;
  quantity: number;
  bleedMm: number;
  safeMm: number;
  gapMm: number;
  spacingStrategy?: ProductSpacingStrategy;
  cuttingChannelMm?: number;
  allowRotation: boolean;
  allowScaleDown: boolean;
  assetShortagePolicy: 'blank' | 'cycle';
}

export type OptimizedFixedLayoutMode =
  'fixed-size-maximum-quantity' | 'fixed-quantity-maximum-size';

export interface MixedProductCreationSpec {
  groups: MixedSizeGroup[];
  optimization: 'cut-efficiency' | 'sheet-utilization';
  bleedMm: number;
  safeMm: number;
  gapMm: number;
  spacingStrategy?: ProductSpacingStrategy;
  cuttingChannelMm?: number;
  assetShortagePolicy: 'blank' | 'cycle';
}

/** Rename a project without changing production geometry or resource references. */
export const replaceProjectName = (project: ProjectDocument, name: string): ProjectDocument => ({
  ...project,
  name: NameSchema.parse(name),
});

const resolvedProductSpacing = (spec: ProductSpacingSpec) => {
  const requested = spec.spacingStrategy ?? 'auto';
  const spacingStrategy: SpacingStrategy =
    requested === 'auto'
      ? spec.bleedMm > 0
        ? 'independent-bleed'
        : spec.gapMm === 0
          ? 'common-cut'
          : 'white-gap'
      : requested;
  const cuttingChannelMm =
    spacingStrategy === 'independent-channel' ? (spec.cuttingChannelMm ?? 0) : 0;
  const requiredGapMm = minimumTrimGapMm({
    strategy: spacingStrategy,
    userGapMm: spec.gapMm,
    bleedAEdgeMm: spec.bleedMm,
    bleedBEdgeMm: spec.bleedMm,
    cuttingChannelMm,
  });
  return {
    spacingStrategy,
    cuttingChannelMm,
    gapMm:
      spacingStrategy === 'common-cut'
        ? 0
        : spacingStrategy === 'white-gap'
          ? spec.gapMm
          : Math.max(spec.gapMm, requiredGapMm),
  };
};

export const isProductSpacingConfigurationValid = (spec: ProductSpacingSpec) => {
  const strategy = spec.spacingStrategy ?? 'auto';
  const channel = spec.cuttingChannelMm ?? 0;
  return (
    Number.isFinite(channel) &&
    channel >= 0 &&
    !(spec.bleedMm > 0 && (strategy === 'common-cut' || strategy === 'white-gap')) &&
    !(strategy === 'independent-channel' && channel <= 0)
  );
};

export const effectiveFixedProductGapMm = (spec: FixedProductCreationSpec) =>
  resolvedProductSpacing(spec).gapMm;

export const effectiveMixedProductGapMm = (spec: MixedProductCreationSpec) =>
  resolvedProductSpacing(spec).gapMm;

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

const arrangeProjectItems = (
  project: ProjectDocument,
  itemIds: readonly string[],
  arrange: (rects: readonly RectMm[]) => RectMm[],
  minimumCount: number,
): ProjectDocument => {
  const ids = itemIdSet(itemIds);
  const selected = project.items.filter((item) => ids.has(item.id));
  if (selected.length < minimumCount || selected.some((item) => item.locked)) return project;
  const arranged = arrange(selected.map((item) => item.trimBoxMm));
  const rectById = new Map(selected.map((item, index) => [item.id, arranged[index]!]));
  return {
    ...project,
    items: project.items.map((item) => {
      const trimBoxMm = rectById.get(item.id);
      return trimBoxMm === undefined
        ? item
        : {
            ...item,
            trimBoxMm,
            ...(item.placement !== undefined && {
              placement: { ...item.placement, frameMm: { ...trimBoxMm } },
            }),
          };
    }),
  };
};

export const alignProjectItems = (
  project: ProjectDocument,
  itemIds: readonly string[],
  mode: AlignmentMode,
): ProjectDocument => arrangeProjectItems(project, itemIds, (rects) => alignRects(rects, mode), 2);

export const distributeProjectItems = (
  project: ProjectDocument,
  itemIds: readonly string[],
  axis: 'horizontal' | 'vertical',
): ProjectDocument =>
  arrangeProjectItems(project, itemIds, (rects) => distributeRects(rects, axis), 3);

/** Centre one or more products as a group inside the authoritative Imposition Box. */
export const centerProjectItemsInImposition = (
  project: ProjectDocument,
  itemIds: readonly string[],
  axis: CenterAxis,
): ProjectDocument =>
  arrangeProjectItems(
    project,
    itemIds,
    (rects) => centerRectsInBounds(rects, getImpositionBoxMm(project), axis),
    1,
  );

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
        bleedInsetsMm: rotateInsetsClockwise(item.bleedInsetsMm),
        safeInsetsMm: rotateInsetsClockwise(item.safeInsetsMm),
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

export const setProjectItemAspectRatioLocked = (
  project: ProjectDocument,
  itemId: string,
  aspectRatioLocked: boolean,
): ProjectDocument => ({
  ...project,
  items: project.items.map((item) => (item.id === itemId ? { ...item, aspectRatioLocked } : item)),
});

export const setProjectItemLocked = (
  project: ProjectDocument,
  itemId: string,
  locked: boolean,
): ProjectDocument => ({
  ...project,
  items: project.items.map((item) => (item.id === itemId ? { ...item, locked } : item)),
});

export interface DuplicateProjectItemsResult {
  project: ProjectDocument;
  duplicatedItemIds: string[];
}

/** Duplicate one unlocked selection while preserving its relative Paper-space geometry. */
export const duplicateProjectItems = (
  project: ProjectDocument,
  itemIds: readonly string[],
  createId: () => string = () => crypto.randomUUID(),
): DuplicateProjectItemsResult => {
  const ids = itemIdSet(itemIds);
  const selected = project.items.filter((item) => ids.has(item.id));
  if (selected.length === 0 || selected.some((item) => item.locked)) {
    return { project, duplicatedItemIds: [] };
  }
  const paper = getPaperBoxMm(project.printProfile);
  const left = Math.min(...selected.map((item) => item.trimBoxMm.x));
  const top = Math.min(...selected.map((item) => item.trimBoxMm.y));
  const right = Math.max(...selected.map((item) => item.trimBoxMm.x + item.trimBoxMm.width));
  const bottom = Math.max(...selected.map((item) => item.trimBoxMm.y + item.trimBoxMm.height));
  const offset = 5;
  const dxMm = right + offset <= paper.width ? offset : left - offset >= 0 ? -offset : 0;
  const dyMm = bottom + offset <= paper.height ? offset : top - offset >= 0 ? -offset : 0;
  const duplicates = selected.map((item) => {
    const id = `item-${createId()}`;
    const trimBoxMm = moveRect(item.trimBoxMm, dxMm, dyMm);
    return {
      ...item,
      id,
      name: `${item.name} ${strings.properties.duplicateSuffix}`,
      trimBoxMm,
      ...(item.placement !== undefined && {
        placement: {
          ...item.placement,
          frameMm: moveRect(item.placement.frameMm, dxMm, dyMm),
        },
      }),
    };
  });
  return {
    project: { ...project, items: [...project.items, ...duplicates] },
    duplicatedItemIds: duplicates.map((item) => item.id),
  };
};

export const addProjectItem = (project: ProjectDocument, item: ProductItem): ProjectDocument => ({
  ...project,
  items: [...project.items, item],
});

/** Result of atomically adding a persistent guide to a project snapshot. */
export interface AddProjectGuideResult {
  project: ProjectDocument;
  guideId: string;
}

const guideLimitMm = (project: ProjectDocument, axis: GuideSpec['axis']) => {
  const paper = getPaperBoxMm(project.printProfile);
  return axis === 'vertical' ? paper.width : paper.height;
};

/** Add one persistent Paper-global guide. */
export const addProjectGuide = (
  project: ProjectDocument,
  axis: GuideSpec['axis'],
  positionMm: number,
  createId: () => string = () => crypto.randomUUID(),
): AddProjectGuideResult => {
  requireFinite(positionMm, 'Guide position');
  if (positionMm < 0 || positionMm > guideLimitMm(project, axis)) {
    throw new RangeError('Guide position must stay inside the Paper Box');
  }
  const guideId = `guide-${createId()}`;
  return {
    project: {
      ...project,
      guidesMm: [...project.guidesMm, { id: guideId, axis, positionMm, locked: false }],
    },
    guideId,
  };
};

/** Set one unlocked guide position without changing its axis. */
export const setProjectGuidePosition = (
  project: ProjectDocument,
  guideId: string,
  positionMm: number,
): ProjectDocument => {
  requireFinite(positionMm, 'Guide position');
  const guide = project.guidesMm.find((candidate) => candidate.id === guideId);
  if (guide === undefined || guide.locked) return project;
  if (positionMm < 0 || positionMm > guideLimitMm(project, guide.axis)) {
    throw new RangeError('Guide position must stay inside the Paper Box');
  }
  return {
    ...project,
    guidesMm: project.guidesMm.map((candidate) =>
      candidate.id === guideId ? { ...candidate, positionMm } : candidate,
    ),
  };
};

export const setProjectGuideLocked = (
  project: ProjectDocument,
  guideId: string,
  locked: boolean,
): ProjectDocument => ({
  ...project,
  guidesMm: project.guidesMm.map((guide) => (guide.id === guideId ? { ...guide, locked } : guide)),
});

export const deleteProjectGuide = (project: ProjectDocument, guideId: string): ProjectDocument => {
  const guide = project.guidesMm.find((candidate) => candidate.id === guideId);
  if (guide?.locked !== false) return project;
  return { ...project, guidesMm: project.guidesMm.filter((candidate) => candidate.id !== guideId) };
};

const validateProductCreationSpec = (spec: FixedProductCreationSpec) => {
  if (
    !Number.isFinite(spec.trimWidthMm) ||
    !Number.isFinite(spec.trimHeightMm) ||
    spec.trimWidthMm <= 0 ||
    spec.trimHeightMm <= 0 ||
    !Number.isInteger(spec.quantity) ||
    spec.quantity < 1 ||
    !Number.isFinite(spec.bleedMm) ||
    spec.bleedMm < 0 ||
    !Number.isFinite(spec.safeMm) ||
    spec.safeMm < 0 ||
    !Number.isFinite(spec.gapMm) ||
    spec.gapMm < 0 ||
    !isProductSpacingConfigurationValid(spec) ||
    spec.safeMm * 2 > spec.trimWidthMm ||
    spec.safeMm * 2 > spec.trimHeightMm
  ) {
    throw new RangeError('Product dimensions, quantity, bleed, safe area and gap are invalid');
  }
};

const fixedLayoutRequest = (spec: FixedProductCreationSpec) => {
  const spacing = resolvedProductSpacing(spec);
  return {
    mode: 'fixed-size-fixed-quantity' as const,
    trimWidthMm: spec.trimWidthMm,
    trimHeightMm: spec.trimHeightMm,
    quantity: spec.quantity,
    allowRotation: spec.allowRotation,
    allowScaleDown: spec.allowScaleDown,
    ...spacing,
    assetShortagePolicy: spec.assetShortagePolicy,
  };
};

/** Replace products from one fixed-size request while keeping asset assignment explicit. */
export const createFixedProjectProducts = (
  project: ProjectDocument,
  spec: FixedProductCreationSpec,
  createId: () => string = () => crypto.randomUUID(),
): ProjectDocument => {
  validateProductCreationSpec(spec);
  const origin = getImpositionBoxMm(project);
  const uniformBleed = {
    top: spec.bleedMm,
    right: spec.bleedMm,
    bottom: spec.bleedMm,
    left: spec.bleedMm,
  };
  const uniformSafe = {
    top: spec.safeMm,
    right: spec.safeMm,
    bottom: spec.safeMm,
    left: spec.safeMm,
  };
  const items: ProductItem[] = Array.from({ length: spec.quantity }, (_, index) => {
    const asset =
      project.assets[index] ??
      (spec.assetShortagePolicy === 'cycle' && project.assets.length > 0
        ? project.assets[index % project.assets.length]
        : undefined);
    const trimBoxMm = {
      x: origin.x,
      y: origin.y,
      width: spec.trimWidthMm,
      height: spec.trimHeightMm,
    };
    return {
      id: `item-${createId()}`,
      name: `${spec.trimWidthMm} × ${spec.trimHeightMm} mm #${index + 1}`,
      trimBoxMm,
      bleedInsetsMm: { ...uniformBleed },
      safeInsetsMm: { ...uniformSafe },
      ...(asset !== undefined && {
        placement: {
          assetId: asset.id,
          frameMm: { ...trimBoxMm },
          crop: { x: 0, y: 0, width: 1, height: 1 },
          fitMode: 'cover' as const,
          bleedMode: 'fill' as const,
          alignment: { horizontal: 'center' as const, vertical: 'center' as const },
          zoom: 1,
          offsetX: 0,
          offsetY: 0,
          rotationDeg: 0 as const,
          opacity: 1,
        },
      }),
      locked: false,
      aspectRatioLocked: true,
    };
  });
  return {
    ...project,
    items,
    layoutRequest: fixedLayoutRequest(spec),
  };
};

/** Create and place an optimized fixed-product result as one validated project mutation. */
export const createOptimizedFixedProjectProducts = (
  project: ProjectDocument,
  spec: FixedProductCreationSpec,
  result: LayoutResult,
  mode: OptimizedFixedLayoutMode,
  createId: () => string = () => crypto.randomUUID(),
): ProjectDocument => {
  validateProductCreationSpec(spec);
  if (
    !result.geometricFit ||
    result.scaleApplied !== 1 ||
    result.placements.length !== spec.quantity
  ) {
    throw new RangeError('Optimized layout must fit at authoritative size and match quantity');
  }
  const created = createFixedProjectProducts(project, spec, createId);
  const placements = result.placements.map((placement, index) => ({
    ...placement,
    itemId: created.items[index]!.id,
  }));
  const applied = applyLayoutToProject(created, { ...result, placements });
  const spacing = {
    ...resolvedProductSpacing(spec),
    assetShortagePolicy: spec.assetShortagePolicy,
  };
  return {
    ...applied,
    layoutRequest:
      mode === 'fixed-size-maximum-quantity'
        ? {
            mode,
            trimWidthMm: spec.trimWidthMm,
            trimHeightMm: spec.trimHeightMm,
            allowRotation: spec.allowRotation,
            ...spacing,
          }
        : {
            mode,
            quantity: spec.quantity,
            aspectRatio: spec.trimWidthMm / spec.trimHeightMm,
            allowRotation: spec.allowRotation,
            ...spacing,
          },
  };
};

const validateMixedProductCreationSpec = (spec: MixedProductCreationSpec) => {
  if (
    spec.groups.length === 0 ||
    !Number.isFinite(spec.bleedMm) ||
    spec.bleedMm < 0 ||
    !Number.isFinite(spec.safeMm) ||
    spec.safeMm < 0 ||
    !Number.isFinite(spec.gapMm) ||
    spec.gapMm < 0 ||
    !isProductSpacingConfigurationValid(spec)
  ) {
    throw new RangeError('Mixed product groups, bleed, safe area and gap are invalid');
  }
  const groupIds = new Set<string>();
  for (const group of spec.groups) {
    if (
      groupIds.has(group.id) ||
      !Number.isFinite(group.trimWidthMm) ||
      !Number.isFinite(group.trimHeightMm) ||
      group.trimWidthMm <= 0 ||
      group.trimHeightMm <= 0 ||
      !Number.isInteger(group.quantity) ||
      group.quantity < 1 ||
      spec.safeMm * 2 > group.trimWidthMm ||
      spec.safeMm * 2 > group.trimHeightMm
    ) {
      throw new RangeError('Mixed product group dimensions or quantities are invalid');
    }
    groupIds.add(group.id);
  }
};

/** Create mixed products and apply one authoritative packing result atomically. */
export const createMixedProjectProducts = (
  project: ProjectDocument,
  spec: MixedProductCreationSpec,
  result: LayoutResult,
  createId: () => string = () => crypto.randomUUID(),
): ProjectDocument => {
  validateMixedProductCreationSpec(spec);
  const expectedPlaceholders = spec.groups.flatMap((group) =>
    Array.from({ length: group.quantity }, (_, index) => mixedLayoutItemId(group.id, index)),
  );
  const placementIds = result.placements.map((placement) => placement.itemId);
  if (
    !result.geometricFit ||
    result.scaleApplied !== 1 ||
    placementIds.length !== expectedPlaceholders.length ||
    new Set(placementIds).size !== placementIds.length ||
    expectedPlaceholders.some((id) => !placementIds.includes(id))
  ) {
    throw new RangeError('Mixed layout must fit at authoritative size and match every group item');
  }
  const origin = getImpositionBoxMm(project);
  const uniformBleed = {
    top: spec.bleedMm,
    right: spec.bleedMm,
    bottom: spec.bleedMm,
    left: spec.bleedMm,
  };
  const uniformSafe = {
    top: spec.safeMm,
    right: spec.safeMm,
    bottom: spec.safeMm,
    left: spec.safeMm,
  };
  let assetIndex = 0;
  const placeholderToItemId = new Map<string, string>();
  const items = spec.groups.flatMap((group) =>
    Array.from({ length: group.quantity }, (_, index): ProductItem => {
      const placeholder = mixedLayoutItemId(group.id, index);
      const id = `item-${createId()}`;
      placeholderToItemId.set(placeholder, id);
      const asset =
        project.assets[assetIndex] ??
        (spec.assetShortagePolicy === 'cycle' && project.assets.length > 0
          ? project.assets[assetIndex % project.assets.length]
          : undefined);
      assetIndex += 1;
      const trimBoxMm = {
        x: origin.x,
        y: origin.y,
        width: group.trimWidthMm,
        height: group.trimHeightMm,
      };
      return {
        id,
        name: `${group.name} #${index + 1}`,
        trimBoxMm,
        bleedInsetsMm: { ...uniformBleed },
        safeInsetsMm: { ...uniformSafe },
        ...(asset !== undefined && {
          placement: {
            assetId: asset.id,
            frameMm: { ...trimBoxMm },
            crop: { x: 0, y: 0, width: 1, height: 1 },
            fitMode: 'cover' as const,
            bleedMode: 'fill' as const,
            alignment: { horizontal: 'center' as const, vertical: 'center' as const },
            zoom: 1,
            offsetX: 0,
            offsetY: 0,
            rotationDeg: 0 as const,
            opacity: 1,
          },
        }),
        quantityGroupId: group.id,
        locked: false,
        aspectRatioLocked: true,
      };
    }),
  );
  const placements = result.placements.map((placement) => {
    const itemId = placeholderToItemId.get(placement.itemId);
    if (itemId === undefined) throw new Error(`Missing mixed product mapping: ${placement.itemId}`);
    return { ...placement, itemId };
  });
  const spacing = resolvedProductSpacing(spec);
  const created: ProjectDocument = {
    ...project,
    items,
    layoutRequest: {
      mode: 'mixed-size',
      groups: spec.groups.map((group) => ({ ...group })),
      optimization: spec.optimization,
      ...spacing,
      assetShortagePolicy: spec.assetShortagePolicy,
    },
  };
  return applyLayoutToProject(created, { ...result, placements });
};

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
      profile === undefined
        ? project.profiles
        : existingProfile === undefined
          ? [...project.profiles, profile]
          : existingProfile.relinkState === 'missing' && profile.relinkState === 'linked'
            ? project.profiles.map((candidate) =>
                candidate.id === profile.id ? profile : candidate,
              )
            : project.profiles,
  };
};

/** Replace one asset's metadata while preserving its stable project identity and placements. */
export const replaceProjectAsset = (
  project: ProjectDocument,
  asset: AssetRecord,
  profile?: IccProfileResource,
): ProjectDocument => {
  if (!project.assets.some((candidate) => candidate.id === asset.id)) {
    throw new Error(`Cannot replace unknown asset: ${asset.id}`);
  }
  const existingProfile =
    profile === undefined
      ? undefined
      : project.profiles.find((candidate) => candidate.id === profile.id);
  if (existingProfile !== undefined && existingProfile.sha256 !== profile?.sha256) {
    throw new Error(`ICC profile id collision: ${existingProfile.id}`);
  }
  return {
    ...project,
    assets: project.assets.map((candidate) => (candidate.id === asset.id ? asset : candidate)),
    profiles:
      profile === undefined
        ? project.profiles
        : existingProfile === undefined
          ? [...project.profiles, profile]
          : existingProfile.relinkState === 'missing' && profile.relinkState === 'linked'
            ? project.profiles.map((candidate) =>
                candidate.id === profile.id ? profile : candidate,
              )
            : project.profiles,
  };
};

/** Restore one ICC descriptor without changing any asset or output-profile references. */
export const replaceProjectProfile = (
  project: ProjectDocument,
  profile: IccProfileResource,
): ProjectDocument => {
  const existing = project.profiles.find((candidate) => candidate.id === profile.id);
  if (existing === undefined) throw new Error(`Cannot replace unknown ICC profile: ${profile.id}`);
  if (existing.sha256 !== profile.sha256) {
    throw new Error(`ICC profile digest mismatch: ${profile.id}`);
  }
  return ProjectDocumentSchema.parse({
    ...project,
    profiles: project.profiles.map((candidate) =>
      candidate.id === profile.id ? profile : candidate,
    ),
  });
};

/** Add a validated ICC descriptor or restore the matching missing resource. */
export const addProjectProfile = (
  project: ProjectDocument,
  profile: IccProfileResource,
): ProjectDocument => {
  const idMatch = project.profiles.find((candidate) => candidate.id === profile.id);
  if (idMatch !== undefined && idMatch.sha256 !== profile.sha256) {
    throw new Error(`ICC profile id collision: ${profile.id}`);
  }
  const digestMatch = project.profiles.find((candidate) => candidate.sha256 === profile.sha256);
  if (digestMatch !== undefined && digestMatch.id !== profile.id) {
    throw new Error(`ICC profile digest collision: ${profile.sha256}`);
  }
  if (idMatch?.relinkState === 'linked') return project;
  return ProjectDocumentSchema.parse({
    ...project,
    profiles:
      idMatch === undefined
        ? [...project.profiles, profile]
        : project.profiles.map((candidate) => (candidate.id === profile.id ? profile : candidate)),
  });
};

/** Assign a linked, colour-space-compatible input ICC to an untagged asset. */
export const replaceAssetInputProfile = (
  project: ProjectDocument,
  assetId: string,
  profileId: string | undefined,
): ProjectDocument => {
  const asset = project.assets.find((candidate) => candidate.id === assetId);
  if (asset === undefined) throw new Error(`Unknown input-profile asset: ${assetId}`);
  if (asset.iccProfileResourceId !== undefined) {
    throw new Error(`Asset already has an embedded ICC profile: ${asset.name}`);
  }
  if (profileId !== undefined) {
    const profile = project.profiles.find((candidate) => candidate.id === profileId);
    if (profile === undefined) throw new Error(`Unknown input ICC profile: ${profileId}`);
    if (profile.relinkState !== 'linked') throw new Error(`输入 ICC 配置不可用：${profile.name}`);
    if (asset.colorModel === undefined || asset.colorModel === 'other') {
      throw new Error(`无法确定资源色彩模型：${asset.name}`);
    }
    if (profile.colorSpace !== asset.colorModel) {
      throw new Error(
        `输入 ICC 色彩空间不匹配：需要 ${asset.colorModel}，实际 ${profile.colorSpace}`,
      );
    }
  }
  const assignments = Object.fromEntries(
    Object.entries(project.colorManagement.inputProfileAssignments).filter(
      ([candidateAssetId]) => candidateAssetId !== assetId,
    ),
  );
  if (profileId !== undefined) assignments[assetId] = profileId;
  return ProjectDocumentSchema.parse({
    ...project,
    colorManagement: {
      ...project.colorManagement,
      inputProfileAssignments: assignments,
    },
  });
};

/** Remove a logical asset and detach every placement/assignment that references it. */
export const deleteProjectAsset = (project: ProjectDocument, assetId: string): ProjectDocument => {
  if (!project.assets.some((asset) => asset.id === assetId)) return project;
  return {
    ...project,
    assets: project.assets.filter((asset) => asset.id !== assetId),
    items: project.items.map((item) => {
      if (item.placement?.assetId !== assetId) return item;
      const withoutPlacement = { ...item };
      delete withoutPlacement.placement;
      return withoutPlacement;
    }),
    colorManagement: {
      ...project.colorManagement,
      inputProfileAssignments: Object.fromEntries(
        Object.entries(project.colorManagement.inputProfileAssignments).filter(
          ([candidateAssetId]) => candidateAssetId !== assetId,
        ),
      ),
    },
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

const applyProfileOutputRecipe = (
  project: ProjectDocument,
  printProfile: PrintConditionProfile,
): ProjectDocument => {
  if (printProfile.outputRecipe.canvas === 'full-sheet-pdf') {
    return {
      ...project,
      export: {
        format: 'pdf',
        ppi: project.export.ppi,
        range: 'paper-box',
        bitsPerSample: 8,
        colorSpace: 'srgb',
        rasterFormat: 'png',
      },
      colorManagement: {
        ...project.colorManagement,
        outputProfileResourceId: undefined,
      },
    };
  }

  if (project.export.format === 'pdf') {
    return {
      ...project,
      export: {
        format: 'jpeg',
        ppi: project.export.ppi,
        range: 'printable-box',
        quality: 95,
        colorSpace: 'srgb',
        bitsPerSample: 8,
      },
    };
  }

  return {
    ...project,
    export: { ...project.export, range: 'printable-box' },
  };
};

export const replacePrintProfile = (
  project: ProjectDocument,
  printProfile: PrintConditionProfile,
): ProjectDocument => {
  const paper = getPaperBoxMm(printProfile);
  return applyProfileOutputRecipe(
    {
      ...project,
      printProfile,
      guidesMm: project.guidesMm.map((guide) => ({
        ...guide,
        positionMm: Math.min(
          guide.positionMm,
          guide.axis === 'vertical' ? paper.width : paper.height,
        ),
      })),
    },
    printProfile,
  );
};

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

/** Replace selected products' content-safe insets without changing Trim or Bleed geometry. */
export const updateItemSafe = (
  project: ProjectDocument,
  itemIds: readonly string[],
  safeInsetsMm: InsetsMm,
): ProjectDocument => {
  const ids = itemIdSet(itemIds);
  return {
    ...project,
    items: project.items.map((item) =>
      ids.has(item.id) ? { ...item, safeInsetsMm: { ...safeInsetsMm } } : item,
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

const defaultImagePlacement = (item: ProductItem, assetId: string): ImagePlacement => ({
  assetId,
  frameMm: { ...item.trimBoxMm },
  crop: { x: 0, y: 0, width: 1, height: 1 },
  fitMode: 'cover',
  bleedMode: 'fill',
  alignment: { horizontal: 'center', vertical: 'center' },
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotationDeg: 0,
  opacity: 1,
});

/** Assign or clear image content without changing any product geometry. */
export const replaceItemAsset = (
  project: ProjectDocument,
  itemId: string,
  assetId: string | undefined,
): ProjectDocument => {
  const item = project.items.find((candidate) => candidate.id === itemId);
  if (item === undefined) throw new Error(`Unknown product item: ${itemId}`);
  if (assetId !== undefined) {
    const asset = project.assets.find((candidate) => candidate.id === assetId);
    if (asset === undefined) throw new Error(`Unknown image asset: ${assetId}`);
    if (asset.relinkState !== 'linked')
      throw new Error(`Image asset requires relinking: ${assetId}`);
  }
  return {
    ...project,
    items: project.items.map((candidate) => {
      if (candidate.id !== itemId) return candidate;
      if (assetId === undefined) {
        if (candidate.placement === undefined) return candidate;
        const next = { ...candidate };
        delete next.placement;
        return next;
      }
      if (candidate.placement?.assetId === assetId) return candidate;
      const placement =
        candidate.placement === undefined
          ? defaultImagePlacement(candidate, assetId)
          : {
              ...candidate.placement,
              assetId,
              crop: { x: 0, y: 0, width: 1, height: 1 },
              zoom: 1,
              offsetX: 0,
              offsetY: 0,
              rotationDeg: 0 as const,
            };
      return { ...candidate, placement };
    }),
  };
};

export type ImagePlacementControls = Pick<
  ImagePlacement,
  | 'fitMode'
  | 'bleedMode'
  | 'alignment'
  | 'zoom'
  | 'offsetX'
  | 'offsetY'
  | 'rotationDeg'
  | 'opacity'
  | 'cropAspectRatioLocked'
>;

/** Update image-content controls without changing Trim or frame geometry. */
export const updateImagePlacementControls = (
  project: ProjectDocument,
  itemId: string,
  patch: Partial<ImagePlacementControls>,
): ProjectDocument => ({
  ...project,
  items: project.items.map((item) =>
    item.id === itemId && item.placement !== undefined
      ? {
          ...item,
          placement: {
            ...item.placement,
            ...patch,
            ...(patch.alignment !== undefined && { alignment: { ...patch.alignment } }),
          },
        }
      : item,
  ),
});

/** Translate image content in Paper-space millimetres without moving product geometry. */
export const moveImageContent = (
  project: ProjectDocument,
  itemId: string,
  dxMm: number,
  dyMm: number,
): ProjectDocument => {
  if (!Number.isFinite(dxMm) || !Number.isFinite(dyMm)) {
    throw new RangeError('Image content movement must be finite');
  }
  return {
    ...project,
    items: project.items.map((item) =>
      item.id === itemId && item.placement !== undefined
        ? {
            ...item,
            placement: {
              ...item.placement,
              offsetX: item.placement.offsetX + dxMm,
              offsetY: item.placement.offsetY + dyMm,
            },
          }
        : item,
    ),
  };
};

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

/** Apply one fixed-size solve and persist the exact parameters used by that solve. */
export const applyFixedLayoutToProject = (
  project: ProjectDocument,
  result: LayoutResult,
  spec: FixedProductCreationSpec,
): ProjectDocument => {
  validateProductCreationSpec(spec);
  const projectItemIds = new Set(project.items.map((item) => item.id));
  const placementItemIds = new Set(result.placements.map((placement) => placement.itemId));
  if (
    !result.geometricFit ||
    result.placements.length !== spec.quantity ||
    project.items.length !== spec.quantity ||
    placementItemIds.size !== projectItemIds.size ||
    [...projectItemIds].some((itemId) => !placementItemIds.has(itemId)) ||
    result.placements.some(
      (placement) =>
        spec.safeMm * 2 > placement.rectMm.width || spec.safeMm * 2 > placement.rectMm.height,
    )
  ) {
    throw new RangeError('Fixed layout must fit every current product and its safe area');
  }
  const applied = applyLayoutToProject(project, result);
  const uniformBleed = {
    top: spec.bleedMm,
    right: spec.bleedMm,
    bottom: spec.bleedMm,
    left: spec.bleedMm,
  };
  const uniformSafe = {
    top: spec.safeMm,
    right: spec.safeMm,
    bottom: spec.safeMm,
    left: spec.safeMm,
  };
  return ProjectDocumentSchema.parse({
    ...applied,
    items: applied.items.map((item) => ({
      ...item,
      bleedInsetsMm: { ...uniformBleed },
      safeInsetsMm: { ...uniformSafe },
    })),
    layoutRequest: fixedLayoutRequest(spec),
  });
};

/** Switch encoder contracts while keeping PPI/range and color settings consistent. */
export const replaceExportFormat = (
  project: ProjectDocument,
  format: 'jpeg' | 'png' | 'pdf' | 'tiff',
): ProjectDocument => {
  const common = { ppi: project.export.ppi, range: project.export.range };
  const rasterOutputProfileId =
    project.export.format === 'png' || project.export.format === 'tiff'
      ? project.export.outputProfileResourceId
      : BUILTIN_SRGB_PROFILE_ID;
  return ProjectDocumentSchema.parse({
    ...project,
    export:
      format === 'jpeg'
        ? {
            format: 'jpeg',
            ...common,
            quality: project.export.format === 'jpeg' ? project.export.quality : 95,
            colorSpace: 'srgb',
            bitsPerSample: 8,
          }
        : format === 'pdf'
          ? {
              format: 'pdf',
              ...common,
              bitsPerSample: 8,
              colorSpace: 'srgb',
              rasterFormat: 'png',
            }
          : format === 'png'
            ? {
                format: 'png',
                ...common,
                bitsPerSample: 16,
                colorModel: 'rgb',
                compression: 'deflate',
                outputProfileResourceId: rasterOutputProfileId,
              }
            : {
                format: 'tiff',
                ...common,
                bitsPerSample: 16,
                colorModel: 'rgb',
                compression: 'deflate',
                outputProfileResourceId: rasterOutputProfileId,
              },
    colorManagement: {
      ...project.colorManagement,
      ...(format === 'tiff' || format === 'png'
        ? { outputProfileResourceId: rasterOutputProfileId }
        : { outputProfileResourceId: undefined }),
    },
  });
};

/** Select a linked RGB output ICC for the 16-bit PNG/TIFF render path. */
export const replaceExportOutputProfile = (
  project: ProjectDocument,
  profileId: string,
): ProjectDocument => {
  if (project.export.format !== 'png' && project.export.format !== 'tiff') {
    throw new Error('只有 PNG/TIFF 可以选择输出 ICC 配置');
  }
  if (profileId !== BUILTIN_SRGB_PROFILE_ID) {
    const profile = project.profiles.find((candidate) => candidate.id === profileId);
    if (profile === undefined) throw new Error(`Unknown output ICC profile: ${profileId}`);
    if (profile.relinkState !== 'linked') throw new Error(`输出 ICC 配置不可用：${profile.name}`);
    if (profile.colorSpace !== 'rgb') throw new Error(`输出 ICC 必须为 RGB：${profile.name}`);
  }
  return ProjectDocumentSchema.parse({
    ...project,
    export: { ...project.export, outputProfileResourceId: profileId },
    colorManagement: { ...project.colorManagement, outputProfileResourceId: profileId },
  });
};

/** Update target PPI without changing any physical geometry. */
export const replaceExportPpi = (project: ProjectDocument, ppi: number): ProjectDocument =>
  ProjectDocumentSchema.parse({
    ...project,
    export: { ...project.export, ppi },
  });

/** Replace the persisted effective-resolution quality boundaries. */
export const replacePpiThresholds = (
  project: ProjectDocument,
  thresholds: PpiThresholds,
): ProjectDocument => ({
  ...project,
  ppiThresholds: PpiThresholdsSchema.parse(thresholds),
});

/** Change the physical export extent without changing page or item geometry. */
export const replaceExportRange = (
  project: ProjectDocument,
  range: 'printable-box' | 'paper-box',
): ProjectDocument =>
  ProjectDocumentSchema.parse({
    ...project,
    export: { ...project.export, range },
  });
