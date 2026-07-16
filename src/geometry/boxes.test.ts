import { describe, expect, test } from 'vitest';
import { makeP708Profile, makeProject } from '../tests/builders';
import {
  getImpositionBoxMm,
  getImpositionAvailableBoxMm,
  getItemsOutsideImpositionIds,
  getItemBoxesMm,
  getPaperBoxMm,
  getPrintableBoxMm,
  getQualityBoxMm,
} from './boxes';

describe('print and item boxes', () => {
  test('derives P708 paper, printable, quality, and imposition boxes', () => {
    const profile = makeP708Profile();
    profile.qualityInsetsFeedRelativeMm = {
      leading: 5,
      trailing: 6,
      crossLeft: 7,
      crossRight: 8,
    };
    const project = makeProject();
    project.printProfile = profile;
    project.printProfile.userSafetyInsetsMm = { top: 1, right: 2, bottom: 3, left: 4 };
    project.impositionInsetsMm = { top: 1, right: 2, bottom: 3, left: 4 };

    expect(getPaperBoxMm(profile)).toEqual({ x: 0, y: 0, width: 210, height: 297 });
    expect(getPrintableBoxMm(profile)).toEqual({ x: 3, y: 3, width: 204, height: 291 });
    expect(getQualityBoxMm(profile)).toEqual({ x: 8, y: 5, width: 195, height: 286 });
    expect(getImpositionAvailableBoxMm(project)).toEqual({
      x: 7,
      y: 4,
      width: 198,
      height: 287,
    });
    expect(getImpositionBoxMm(project)).toEqual({ x: 11, y: 5, width: 192, height: 283 });
  });

  test('derives bleed and safe boxes from trim geometry', () => {
    const item = makeProject().items[0]!;
    item.trimBoxMm = { x: 20, y: 30, width: 100, height: 148 };
    item.bleedInsetsMm = { top: 3, right: 4, bottom: 5, left: 6 };
    item.safeInsetsMm = { top: 7, right: 8, bottom: 9, left: 10 };

    expect(getItemBoxesMm(item)).toEqual({
      trim: item.trimBoxMm,
      bleed: { x: 14, y: 27, width: 110, height: 156 },
      safe: { x: 30, y: 37, width: 82, height: 132 },
    });
  });

  test('reports complete Bleed Boxes that leave the Imposition Box', () => {
    const project = makeProject();
    project.printProfile.userSafetyInsetsMm = { top: 5, right: 5, bottom: 5, left: 5 };
    expect(getItemsOutsideImpositionIds(project)).toEqual(['item-1']);
    project.items[0]!.trimBoxMm = { x: 12, y: 12, width: 100, height: 148 };
    expect(getItemsOutsideImpositionIds(project)).toEqual([]);
  });
});
