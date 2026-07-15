import type { FeedRelativeInsetsMm, InsetsMm } from '@/domain/common';
import type {
  FeedEdge,
  PaperSpec,
  PrintConditionProfile,
  PrintOrientation,
} from '@/domain/print-profile';

export const getOrientedPaperDimensions = (
  paper: PaperSpec,
  orientation: PrintOrientation,
): { widthMm: number; heightMm: number } =>
  orientation === 'portrait'
    ? { widthMm: paper.widthMm, heightMm: paper.heightMm }
    : { widthMm: paper.heightMm, heightMm: paper.widthMm };

export const feedRelativeToPageInsets = (
  insets: FeedRelativeInsetsMm,
  orientation: PrintOrientation,
  feedEdge: FeedEdge,
): InsetsMm => {
  const leadingPageEdge = {
    portrait: { short: 'top', long: 'left' },
    landscape: { short: 'left', long: 'top' },
  } as const satisfies Record<PrintOrientation, Record<FeedEdge, 'top' | 'left'>>;

  return leadingPageEdge[orientation][feedEdge] === 'top'
    ? {
        top: insets.leading,
        right: insets.crossLeft,
        bottom: insets.trailing,
        left: insets.crossRight,
      }
    : {
        top: insets.crossLeft,
        right: insets.trailing,
        bottom: insets.crossRight,
        left: insets.leading,
      };
};

export const getPrintablePageInsets = (profile: PrintConditionProfile): InsetsMm =>
  feedRelativeToPageInsets(
    profile.hardInsetsFeedRelativeMm,
    profile.orientation,
    profile.condition.feedEdge,
  );
