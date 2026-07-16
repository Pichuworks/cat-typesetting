import type { ProductItem, ProjectDocument } from '@/domain/project';
import type { PrintConditionProfile } from '@/domain/print-profile';
import type { RectMm } from '@/domain/common';
import { feedRelativeToPageInsets, getOrientedPaperDimensions } from './feed-insets';
import { containsRect, insetRect, outsetRect } from './rect';

export type ItemBoxesMm = {
  trim: RectMm;
  bleed: RectMm;
  safe: RectMm;
};

export const getPaperBoxMm = (profile: PrintConditionProfile): RectMm => {
  const dimensions = getOrientedPaperDimensions(profile.paper, profile.orientation);
  return { x: 0, y: 0, width: dimensions.widthMm, height: dimensions.heightMm };
};

export const getPrintableBoxMm = (profile: PrintConditionProfile): RectMm =>
  insetRect(
    getPaperBoxMm(profile),
    feedRelativeToPageInsets(
      profile.hardInsetsFeedRelativeMm,
      profile.orientation,
      profile.condition.feedEdge,
    ),
  );

export const getQualityBoxMm = (profile: PrintConditionProfile): RectMm | undefined => {
  const insets = profile.qualityInsetsFeedRelativeMm;
  return insets === undefined
    ? undefined
    : insetRect(
        getPaperBoxMm(profile),
        feedRelativeToPageInsets(insets, profile.orientation, profile.condition.feedEdge),
      );
};

/** Printable area after reusable print-profile safety, before project imposition insets. */
export const getImpositionAvailableBoxMm = (project: ProjectDocument): RectMm =>
  insetRect(getPrintableBoxMm(project.printProfile), project.printProfile.userSafetyInsetsMm);

export const getImpositionBoxMm = (project: ProjectDocument): RectMm =>
  insetRect(getImpositionAvailableBoxMm(project), project.impositionInsetsMm);

export const getItemBoxesMm = (item: ProductItem): ItemBoxesMm => ({
  trim: { ...item.trimBoxMm },
  bleed: outsetRect(item.trimBoxMm, item.bleedInsetsMm),
  safe: insetRect(item.trimBoxMm, item.safeInsetsMm),
});

/** Items whose complete Bleed Box leaves the authoritative Imposition Box. */
export const getItemsOutsideImpositionIds = (project: ProjectDocument): string[] => {
  const imposition = getImpositionBoxMm(project);
  return project.items
    .filter((item) => !containsRect(imposition, outsetRect(item.trimBoxMm, item.bleedInsetsMm)))
    .map((item) => item.id);
};
