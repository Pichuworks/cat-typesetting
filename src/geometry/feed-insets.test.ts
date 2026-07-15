import { describe, expect, test } from 'vitest';
import { makeP708Profile } from '../tests/builders';
import {
  feedRelativeToPageInsets,
  getOrientedPaperDimensions,
  getPrintablePageInsets,
} from './feed-insets';

const asymmetric = { leading: 1, trailing: 2, crossLeft: 3, crossRight: 4 };

describe('feed-relative printer geometry', () => {
  test.each([
    ['portrait', 'short', { top: 1, right: 3, bottom: 2, left: 4 }],
    ['portrait', 'long', { top: 3, right: 2, bottom: 4, left: 1 }],
    ['landscape', 'short', { top: 3, right: 2, bottom: 4, left: 1 }],
    ['landscape', 'long', { top: 1, right: 3, bottom: 2, left: 4 }],
  ] as const)('maps %s / %s exhaustively', (orientation, feedEdge, expected) => {
    expect(feedRelativeToPageInsets(asymmetric, orientation, feedEdge)).toEqual(expected);
  });

  test('orients paper dimensions before applying page-relative insets', () => {
    const profile = makeP708Profile();
    expect(getOrientedPaperDimensions(profile.paper, 'portrait')).toEqual({
      widthMm: 210,
      heightMm: 297,
    });
    expect(getOrientedPaperDimensions(profile.paper, 'landscape')).toEqual({
      widthMm: 297,
      heightMm: 210,
    });
    expect(getPrintablePageInsets(profile)).toEqual({ top: 3, right: 3, bottom: 3, left: 3 });
  });
});
